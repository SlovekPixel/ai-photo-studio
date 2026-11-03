import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CreatePhotoSetSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Создать набор фото',
      description:
        'Пустой набор: фото в него грузятся частями через POST /api/photo-sets/{id}/photos. ' +
        'Название — префикс ключей фото в бакете S3 (upload/<название>/), без учёта регистра не повторяется.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Недопустимое название',
      [HttpStatus.CONFLICT]: 'Набор с таким названием уже есть',
    }),
  );
