import {
  PHOTO_MAX_SIZE_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_FILES,
} from 'constants/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { createFilesUpload } from '~/shared/http/files-upload.decorator';

export const PHOTOS_FIELD = 'files';

/** Часть папки — multipart, поле files: до 20 файлов по 30 МБ и 64 МБ всего, в памяти. */
export const PhotosUpload = createFilesUpload({
  field: PHOTOS_FIELD,
  maxFiles: PHOTO_UPLOAD_BATCH_MAX_FILES,
  maxFileBytes: PHOTO_MAX_SIZE_BYTES,
  maxBatchBytes: PHOTO_UPLOAD_BATCH_MAX_BYTES,
  messages: {
    fileTooLarge: GALLERY_MESSAGES.photoTooLarge,
    fileTooLargeDetails: GALLERY_MESSAGES.photoTooLargeDetails,
    batchTooLarge: GALLERY_MESSAGES.batchTooLarge,
    batchTooLargeDetails: GALLERY_MESSAGES.batchTooLargeDetails,
    lengthRequired: GALLERY_MESSAGES.lengthRequired,
    lengthRequiredDetails: GALLERY_MESSAGES.lengthRequiredDetails,
    formFailed: GALLERY_MESSAGES.formFailed,
  },
});
