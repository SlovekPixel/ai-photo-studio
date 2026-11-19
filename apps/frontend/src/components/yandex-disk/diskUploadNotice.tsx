import CloudUploadOutlined from '@ant-design/icons/es/icons/CloudUploadOutlined';
import type { NotificationArgsProps } from 'antd';
import type { DiskUploadType } from 'types/yandex-disk';
import { isUploadActive } from '~/stores/diskUploadsStore';
import { DiskUploadDescription } from './DiskUploadDescription';

type NoticeType = Pick<NotificationArgsProps, 'type' | 'icon' | 'title' | 'description'>;

const titleOf = (upload: DiskUploadType): string => {
  if (isUploadActive(upload)) return 'Выгрузка на Яндекс Диск';
  if (upload.status === 'failed')
    return upload.error?.message ?? 'Выгрузка на Яндекс Диск прервана';
  if (upload.failed > 0) return `Выгружено ${upload.uploaded} из ${upload.total}`;

  return `Выгружено на Яндекс Диск: ${upload.uploaded}`;
};

const typeOf = (upload: DiskUploadType): NotificationArgsProps['type'] => {
  if (isUploadActive(upload)) return 'info';
  if (upload.status === 'failed') return 'error';

  return upload.failed > 0 ? 'warning' : 'success';
};

/** Уведомление о выгрузке на Яндекс Диск: ход, пока идёт, и итог — со ссылкой на папку. */
export const toUploadNotice = (upload: DiskUploadType): NoticeType => ({
  type: typeOf(upload),
  ...(isUploadActive(upload) ? { icon: <CloudUploadOutlined /> } : {}),
  title: titleOf(upload),
  description: <DiskUploadDescription upload={upload} />,
});
