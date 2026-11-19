import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type {
  DiskUploadsListType,
  DiskUploadType,
  StartDiskUploadType,
  YandexDiskStatusType,
} from 'types/yandex-disk';

export interface IYandexDiskControllerPort {
  getStatus(): Promise<YandexDiskStatusType>;
  startUpload(
    body: StartDiskUploadType,
    user: AuthUserType,
    response: Response,
  ): Promise<DiskUploadType>;
  getUploads(user: AuthUserType): Promise<DiskUploadsListType>;
}
