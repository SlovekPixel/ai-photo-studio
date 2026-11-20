import CloudUploadOutlined from '@ant-design/icons/es/icons/CloudUploadOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input, Modal, Tooltip, Typography } from 'antd';
import { DISK_FOLDER_NAME_MAX_LENGTH, YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';
import { useId, useState } from 'react';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useYandexDiskStatus } from '~/hooks/useYandexDiskStatus';
import { startDiskUpload } from '~/stores/diskUploadsApi';
import { selectHasActiveUpload, useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { DISK_FOLDER_RULES } from './diskFolderRules';

interface DiskUploadButtonProps {
  /** Генерация; без неё — выбранные результаты разных генераций (fileIds). */
  setId?: string;
  runId?: string;
  /** Выбранные результаты; нет — все результаты генерации. */
  fileIds?: string[];
  /** Сколько фото уйдёт на Диск. */
  count: number;
  /** С какого названия папки начать — с названия генерации. */
  defaultFolder: string;
  disabled?: boolean;
  /** Подсказка к кнопке — например, что уйдут все результаты. */
  tooltip?: string;
  label?: string;
}

interface FormValuesType {
  folder: string;
}

const NOT_CONFIGURED = 'Яндекс Диск не подключён: администратор не задал токен';
const NOT_CONFIGURED_ADMIN = 'Яндекс Диск не подключён: задайте токен в «Настройках»';
const BUSY = 'Идёт выгрузка на Яндекс Диск — дождитесь её окончания';

/**
 * Выгрузка результатов генерации на Яндекс Диск компании — в ai_photo_studio/<папка>. Окно спрашивает
 * только папку; фото уходят в фоне, ход — в уведомлении. Кнопка неактивна без токена в «Настройках»
 * и пока идёт своя выгрузка: у пользователя одна за раз (бэкенд вторую тоже не примет).
 */
export const DiskUploadButton = ({
  setId,
  runId,
  fileIds,
  count,
  defaultFolder,
  disabled = false,
  tooltip,
  label = 'Выгрузить на Яндекс Диск',
}: DiskUploadButtonProps) => {
  const status = useYandexDiskStatus();
  const isAdmin = useIsAdmin();
  const track = useDiskUploadsStore((state) => state.track);
  const busy = useDiskUploadsStore(selectHasActiveUpload);
  const [open, setOpen] = useState(false);
  // кнопок на странице бывает две (выбранные и вся генерация) — у каждой своя форма и свои id полей
  const formId = `disk-upload${useId()}`;

  const { run: upload, loading } = useRequest(
    async ({ folder }: FormValuesType) => {
      track(await startDiskUpload({ setId, runId, fileIds, folder: folder.trim() }));
      setOpen(false);
    },
    // текст ошибки (Диск не принял токен, нет места) показан глобальным toast; окно остаётся открытым
    { manual: true, onError: () => undefined },
  );

  // почему выгрузить сейчас нельзя
  const blocked =
    status?.configured === false
      ? isAdmin
        ? NOT_CONFIGURED_ADMIN
        : NOT_CONFIGURED
      : busy
        ? BUSY
        : null;
  const button = (
    <Button
      icon={<CloudUploadOutlined />}
      disabled={disabled || blocked !== null}
      onClick={() => setOpen(true)}
    >
      {label}
    </Button>
  );

  return (
    <>
      <Tooltip title={blocked ?? tooltip}>
        {/* у неактивной кнопки подсказка не всплывает — её держит обёртка; она есть всегда,
            чтобы кнопка не пересоздавалась, когда становится активной */}
        <span>{button}</span>
      </Tooltip>

      <Modal
        title="Выгрузить на Яндекс Диск"
        open={open}
        okText="Выгрузить"
        cancelText="Отмена"
        okButtonProps={{ htmlType: 'submit', form: formId }}
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">Фото: {count}</Typography.Paragraph>
        <Form<FormValuesType>
          id={formId}
          name={formId}
          layout="vertical"
          requiredMark={false}
          disabled={loading}
          initialValues={{ folder: defaultFolder }}
          onFinish={upload}
        >
          <Form.Item name="folder" label="Папка" rules={DISK_FOLDER_RULES}>
            <Input
              prefix={
                <Typography.Text type="secondary">{YANDEX_DISK_ROOT_FOLDER}/</Typography.Text>
              }
              maxLength={DISK_FOLDER_NAME_MAX_LENGTH}
              autoComplete="off"
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};
