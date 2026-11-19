import type { DiskUploadType } from 'types/yandex-disk';
import {
  toDiskFolderPath,
  toDiskFolderUrl,
} from '~/modules/yandex-disk/domain/rules/disk-path.rule';
import type { DiskUploadRecordType } from '~/modules/yandex-disk/domain/types/disk-upload.type';

export const toDiskUpload = (upload: DiskUploadRecordType): DiskUploadType => {
  const path = toDiskFolderPath(upload.folder);

  return {
    id: upload.id,
    folder: upload.folder,
    path,
    url: toDiskFolderUrl(path),
    status: upload.status,
    total: upload.total,
    uploaded: upload.uploaded,
    failed: upload.failed,
    failures: upload.failures,
    error: upload.error,
    createdAt: upload.createdAt.toISOString(),
    finishedAt: upload.finishedAt?.toISOString() ?? null,
  };
};
