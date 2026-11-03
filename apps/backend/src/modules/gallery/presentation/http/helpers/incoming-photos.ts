import type { UploadedPhotoFileType } from '~/modules/gallery/application/port/photo-sets.controller.port';
import type { IncomingPhotoType } from '~/modules/gallery/domain/types/photo-set.type';

export const toIncomingPhotos = (files: UploadedPhotoFileType[] | undefined): IncomingPhotoType[] =>
  (files ?? []).map(({ originalname, buffer }) => ({ originalName: originalname, data: buffer }));
