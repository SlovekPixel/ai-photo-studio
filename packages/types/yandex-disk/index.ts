import type { z } from 'zod';
import type {
  diskUploadErrorSchema,
  diskUploadFailureSchema,
  diskUploadSchema,
  diskUploadPreviewSchema,
  diskUploadsListSchema,
  diskUploadStatusSchema,
  startDiskUploadSchema,
  yandexDiskStatusSchema,
} from './schemas';

export type YandexDiskStatusType = z.infer<typeof yandexDiskStatusSchema>;
export type DiskUploadPreviewType = z.infer<typeof diskUploadPreviewSchema>;
export type StartDiskUploadType = z.infer<typeof startDiskUploadSchema>;
export type DiskUploadStatusType = z.infer<typeof diskUploadStatusSchema>;
export type DiskUploadFailureType = z.infer<typeof diskUploadFailureSchema>;
export type DiskUploadErrorType = z.infer<typeof diskUploadErrorSchema>;
export type DiskUploadType = z.infer<typeof diskUploadSchema>;
export type DiskUploadsListType = z.infer<typeof diskUploadsListSchema>;
