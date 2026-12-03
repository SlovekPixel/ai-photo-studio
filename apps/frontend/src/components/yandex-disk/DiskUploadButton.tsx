import CloudUploadOutlined from '@ant-design/icons/es/icons/CloudUploadOutlined';
import { useRequest } from 'ahooks';
import { Button, Modal, Tooltip, Typography } from 'antd';
import type { StartDiskUploadType } from 'types/yandex-disk';
import { useState } from 'react';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useYandexDiskStatus } from '~/hooks/useYandexDiskStatus';
import { previewDiskUpload, startDiskUpload } from '~/stores/diskUploadsApi';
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
  const [target, setTarget] = useState<StartDiskUploadType | null>(null);
  const preview = useRequest(previewDiskUpload, { manual: true });

  const { run: upload, loading } = useRequest(
    async (selection: StartDiskUploadType) => {
      track(await startDiskUpload(selection));
      setTarget(null);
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
      onClick={() => {
        const selection = { setId, runId, fileIds };
        setTarget(selection);
        preview.run(selection);
      }}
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
        open={target !== null}
        okText="Выгрузить"
        cancelText="Отмена"
        onOk={() => target && upload(target)}
        okButtonProps={{
          disabled: preview.loading || !preview.data || !!preview.error || blocked !== null,
        }}
        confirmLoading={loading}
        onCancel={() => {
          preview.cancel();
          setTarget(null);
        }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">
          Фото: {preview.data && !preview.loading && !preview.error ? preview.data.count : count}
        </Typography.Paragraph>
        {preview.loading ? (
          <Typography.Text role="status">Загружаем список папок…</Typography.Text>
        ) : preview.error ? (
          <div role="alert">
            <Typography.Paragraph>Не удалось загрузить список папок.</Typography.Paragraph>
            <Button onClick={preview.refresh}>Повторить</Button>
          </div>
        ) : preview.data ? (
          <>
            <Typography.Text>
              Выбранные фотографии будут сохранены в следующие папки:
            </Typography.Text>
            <ul style={{ maxHeight: '40vh', overflowY: 'auto', overflowWrap: 'anywhere' }}>
              {preview.data.folders.map((folder) => (
                <li key={folder}>{folder}/</li>
              ))}
            </ul>
          </>
        ) : null}
      </Modal>
    </>
  );
};
