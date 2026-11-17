import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { Button, Flex, Progress, Typography } from 'antd';
import { formatBytes } from '~/helpers/formatBytes';
import type { UploadActionType, UploadProgressType } from '../_hooks/usePhotoSetUpload';

interface UploadProgressProps {
  progress: UploadProgressType;
  onCancel: () => void;
}

const WORDING: Record<UploadActionType, { label: string; verb: string }> = {
  upload: { label: 'Ход загрузки', verb: 'Загружается' },
  copy: { label: 'Ход копирования', verb: 'Копируется в' },
  append: { label: 'Ход добавления', verb: 'Добавляется в' },
};

/** Ход загрузки или копирования по байтам: часть за частью, отмена прерывает текущую. */
export const UploadProgress = ({ progress, onCancel }: UploadProgressProps) => {
  const { action, setName, doneFiles, totalFiles, doneBytes, totalBytes } = progress;
  const percent = totalBytes > 0 ? Math.floor((doneBytes / totalBytes) * 100) : 0;
  const { label, verb } = WORDING[action];

  return (
    <Flex vertical gap="small" role="status" aria-label={label}>
      <Typography.Text>
        {verb} «{setName}»: {doneFiles} из {totalFiles} фото, {formatBytes(doneBytes)} из{' '}
        {formatBytes(totalBytes)}
      </Typography.Text>
      <Progress percent={percent} status="active" />
      <Button icon={<StopOutlined />} onClick={onCancel}>
        Отменить
      </Button>
    </Flex>
  );
};
