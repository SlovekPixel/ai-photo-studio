import type { DiskUploadType } from 'types/yandex-disk';

/** Выгрузка на Яндекс Диск, как её отдаёт бэкенд; по умолчанию — только что поставленная в очередь. */
export const diskUpload = (overrides: Partial<DiskUploadType> = {}): DiskUploadType => {
  const folder = overrides.folder ?? 'Обложки осень';
  const path = `ai_photo_studio/${folder}`;

  return {
    id: 'upload-1',
    folder,
    path,
    url: `https://disk.yandex.ru/client/disk/${path.split('/').map(encodeURIComponent).join('/')}`,
    status: 'queued',
    total: 2,
    uploaded: 0,
    failed: 0,
    failures: [],
    error: null,
    createdAt: '2026-11-19T10:00:00.000Z',
    finishedAt: null,
    ...overrides,
  };
};
