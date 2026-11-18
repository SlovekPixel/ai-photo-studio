import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

const ADMIN_ERRORS = {
  ...AUTH_ERRORS,
  [HttpStatus.FORBIDDEN]: 'Менять галерею может только администратор',
} as const;

export const CreateCategorySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Создать подкатегорию',
      description:
        'Появляется сразу в обоих разделах: в фото товара — для артикулов, в контенте WB — с папками ' +
        '«Воронки» и «Обложки». Без учёта регистра название не повторяется. Только администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Недопустимое название',
      [HttpStatus.CONFLICT]: 'Подкатегория с таким названием уже есть',
    }),
  );

export const RenameCategorySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Переименовать подкатегорию',
      description:
        'Меняется название в галерее; папки уже загруженных наборов в бакете остаются прежними. ' +
        'Только администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или недопустимое название',
      [HttpStatus.NOT_FOUND]: 'Подкатегории нет',
      [HttpStatus.CONFLICT]: 'Подкатегория с таким названием уже есть',
    }),
  );

export const DeleteCategorySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить подкатегорию',
      description: 'Только пустую — без наборов в обоих разделах. Только администратор.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Подкатегория удалена' }),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Подкатегории нет',
      [HttpStatus.CONFLICT]: 'В подкатегории есть наборы',
    }),
  );
