import CloudUploadOutlined from '@ant-design/icons/es/icons/CloudUploadOutlined';
import { useRequest } from 'ahooks';
import { Button, Modal, Tooltip, Typography } from 'antd';
import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';
import { useState } from 'react';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useYandexDiskStatus } from '~/hooks/useYandexDiskStatus';
import { startDiskUpload } from '~/stores/diskUploadsApi';
import { selectHasActiveUpload, useDiskUploadsStore } from '~/stores/diskUploadsStore';

interface DiskUploadButtonProps {
  /** Генерация; без неё — выбранные результаты разных генераций (fileIds). */
  setId?: string;
  runId?: string;
  /** Выбранные результаты; нет — все результаты генерации. */
  fileIds?: string[];
  /** Сколько фото уйдёт на Диск. */
  count: number;
  disabled?: boolean;
  /** Подсказка к кнопке — например, что уйдут все результаты. */
  tooltip?: string;
  label?: string;
}

const NOT_CONFIGURED = 'Яндекс Диск не подключён: администратор не задал токен';
const NOT_CONFIGURED_ADMIN = 'Яндекс Диск не подключён: задайте токен в «Настройках»';
const BUSY = 'Идёт выгрузка на Яндекс Диск — дождитесь её окончания';

/** Подтверждение выгрузки. Ход и ссылка на папку отображаются в уведомлении. */
export const DiskUploadButton = ({
  setId,
  runId,
  fileIds,
  count,
  disabled = false,
  tooltip,
  label = 'Выгрузить на Яндекс Диск',
}: DiskUploadButtonProps) => {
  const status = useYandexDiskStatus();
  const isAdmin = useIsAdmin();
  const track = useDiskUploadsStore((state) => state.track);
  const busy = useDiskUploadsStore(selectHasActiveUpload);
  const [open, setOpen] = useState(false);

  const { run: upload, loading } = useRequest(
    async () => {
      track(await startDiskUpload({ setId, runId, fileIds }));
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
        onOk={upload}
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">Фото: {count}</Typography.Paragraph>
        <Typography.Paragraph>
          Фото из Библиотеки сохранятся в {YANDEX_DISK_ROOT_FOLDER} по папкам исходников. Для
          загрузок с компьютера будет создана папка инструмента и запуска. При совпадении имён новый
          файл получит номер.
        </Typography.Paragraph>
      </Modal>
    </>
  );
};
