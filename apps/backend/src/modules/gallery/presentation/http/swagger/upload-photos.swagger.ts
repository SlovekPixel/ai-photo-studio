import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import {
  PHOTO_MAX_SIZE_MB,
  PHOTO_SET_MAX_PHOTOS,
  PHOTO_STORAGE_LIMIT_GB,
  PHOTO_UPLOAD_BATCH_MAX_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_FILES,
} from 'constants/gallery';
import { PHOTOS_FIELD } from '~/modules/gallery/presentation/http/decorators/photos-upload.decorator';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

const BATCH_MAX_MB = PHOTO_UPLOAD_BATCH_MAX_BYTES / 1024 / 1024;

export const UploadPhotosSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Загрузить часть папки в набор',
      description:
        `Папка грузится частями: за запрос — до ${PHOTO_UPLOAD_BATCH_MAX_FILES} файлов и ${BATCH_MAX_MB} МБ, ` +
        `каждое фото — до ${PHOTO_MAX_SIZE_MB} МБ. Тип проверяется по содержимому (PNG, JPEG, WebP): ` +
        'не-фото и повторы имён не сохраняются и перечисляются в rejected, остальные файлы части принимаются. ' +
        `В наборе — до ${PHOTO_SET_MAX_PHOTOS} фото, на все наборы вместе — ${PHOTO_STORAGE_LIMIT_GB} ГБ: ` +
        'часть, которая не влезает, не принимается целиком. Только автор набора и администратор.',
    }),
    ApiBearerAuth(),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [PHOTOS_FIELD],
        properties: {
          [PHOTOS_FIELD]: {
            type: 'array',
            items: { type: 'string', format: 'binary' },
            description: `PNG, JPEG или WebP до ${PHOTO_MAX_SIZE_MB} МБ`,
          },
        },
      },
    }),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID, нет файлов или форма не разобрана',
      [HttpStatus.CONFLICT]: 'В наборе или в хранилище не хватает места для этой части',
      [HttpStatus.LENGTH_REQUIRED]: 'Нет заголовка Content-Length',
      [HttpStatus.PAYLOAD_TOO_LARGE]: `Фото больше ${PHOTO_MAX_SIZE_MB} МБ или часть больше ${BATCH_MAX_MB} МБ`,
    }),
  );
