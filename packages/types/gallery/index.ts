import type { z } from 'zod';
import type {
  categoryBodySchema,
  categorySchema,
  createResultRunArchiveTicketSchema,
  createResultsArchiveTicketSchema,
  createPhotoSetSchema,
  deletePhotosSchema,
  photoDeletionResultSchema,
  photoSchema,
  photoSetDetailsSchema,
  photoSetLocationSchema,
  photoSetSchema,
  photoSetsListSchema,
  photosUploadResultSchema,
  rejectedPhotoSchema,
  renamePhotoSetSchema,
  resultFileDeletionResultSchema,
  resultRunArchiveTicketSchema,
  resultRunDetailsSchema,
  resultRunSchema,
  storageUsageSchema,
} from './schemas';

export type CreatePhotoSetType = z.infer<typeof createPhotoSetSchema>;
export type PhotoSetLocationType = z.infer<typeof photoSetLocationSchema>;
export type CategoryBodyType = z.infer<typeof categoryBodySchema>;
export type CategoryType = z.infer<typeof categorySchema>;
export type RenamePhotoSetType = z.infer<typeof renamePhotoSetSchema>;
export type PhotoSetType = z.infer<typeof photoSetSchema>;
export type StorageUsageType = z.infer<typeof storageUsageSchema>;
export type PhotoSetsListType = z.infer<typeof photoSetsListSchema>;
export type PhotoType = z.infer<typeof photoSchema>;
export type PhotoSetDetailsType = z.infer<typeof photoSetDetailsSchema>;
export type RejectedPhotoType = z.infer<typeof rejectedPhotoSchema>;
export type PhotosUploadResultType = z.infer<typeof photosUploadResultSchema>;
export type DeletePhotosType = z.infer<typeof deletePhotosSchema>;
export type PhotoDeletionResultType = z.infer<typeof photoDeletionResultSchema>;
export type ResultRunType = z.infer<typeof resultRunSchema>;
export type ResultRunDetailsType = z.infer<typeof resultRunDetailsSchema>;
export type ResultRunArchiveTicketType = z.infer<typeof resultRunArchiveTicketSchema>;
export type CreateResultsArchiveTicketType = z.infer<typeof createResultsArchiveTicketSchema>;
export type CreateResultRunArchiveTicketType = z.infer<typeof createResultRunArchiveTicketSchema>;
export type ResultFileDeletionResultType = z.infer<typeof resultFileDeletionResultSchema>;
