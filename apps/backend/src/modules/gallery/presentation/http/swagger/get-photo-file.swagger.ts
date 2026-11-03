import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces } from '@nestjs/swagger';
import { IMAGE_MIME_TYPES } from 'constants/images';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetPhotoFileSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Файл фото',
      description:
        'Содержимое с типом по сигнатуре файла. Браузер кэширует его: фото по ID не меняется.',
    }),
    ApiBearerAuth(),
    ApiProduces(...IMAGE_MIME_TYPES),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Фото нет в наборе или файл пропал из хранилища',
    }),
  );
