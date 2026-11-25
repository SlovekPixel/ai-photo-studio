import { PHOTO_UPLOAD_BATCH_MAX_BYTES, PHOTO_UPLOAD_BATCH_MAX_FILES } from 'constants/gallery';
import { LOGO_PHOTO_MAX_SIZE_BYTES, SVG_LOGO_RASTER_MAX_BYTES } from 'constants/logo-overlay';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import { createFilesUpload } from '~/shared/http/files-upload.decorator';

export const LOGO_PHOTOS_FIELD = 'files';
export const SVG_RASTER_FIELD = 'overlay';

/** Часть фото под логотип — multipart, поле files: до 20 файлов по 10 МБ и 64 МБ всего, в памяти. */
export const LogoPhotosUpload = createFilesUpload({
  field: LOGO_PHOTOS_FIELD,
  maxFiles: PHOTO_UPLOAD_BATCH_MAX_FILES,
  maxFileBytes: LOGO_PHOTO_MAX_SIZE_BYTES,
  maxBatchBytes: PHOTO_UPLOAD_BATCH_MAX_BYTES,
  messages: {
    fileTooLarge: LOGO_MESSAGES.photoTooLarge,
    fileTooLargeDetails: LOGO_MESSAGES.photoTooLargeDetails,
    batchTooLarge: LOGO_MESSAGES.batchTooLarge,
    batchTooLargeDetails: LOGO_MESSAGES.batchTooLargeDetails(
      PHOTO_UPLOAD_BATCH_MAX_FILES,
      PHOTO_UPLOAD_BATCH_MAX_BYTES,
    ),
    lengthRequired: LOGO_MESSAGES.lengthRequired,
    lengthRequiredDetails: LOGO_MESSAGES.lengthRequiredDetails,
    formFailed: LOGO_MESSAGES.formFailed,
  },
});

export const SvgRasterUpload = createFilesUpload({
  field: SVG_RASTER_FIELD,
  maxFiles: 1,
  maxFileBytes: SVG_LOGO_RASTER_MAX_BYTES,
  maxBatchBytes: SVG_LOGO_RASTER_MAX_BYTES,
  messages: {
    fileTooLarge: 'Изображение логотипа слишком большое',
    fileTooLargeDetails: 'Размер подготовленного изображения превышает лимит',
    batchTooLarge: LOGO_MESSAGES.batchTooLarge,
    batchTooLargeDetails: LOGO_MESSAGES.batchTooLargeDetails(1, SVG_LOGO_RASTER_MAX_BYTES),
    lengthRequired: LOGO_MESSAGES.lengthRequired,
    lengthRequiredDetails: LOGO_MESSAGES.lengthRequiredDetails,
    formFailed: LOGO_MESSAGES.formFailed,
  },
});
