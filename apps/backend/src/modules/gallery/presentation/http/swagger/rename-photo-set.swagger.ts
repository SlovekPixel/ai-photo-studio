import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RenamePhotoSetSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Переименовать набор',
      description:
        'Меняется только название: фото и результаты генераций остаются в прежней «папке» бакета, ' +
        'поэтому переименование мгновенное и не мешает идущим генерациям. ' +
        'Без учёта регистра название не повторяется; своё же в другом регистре — можно. ' +
        'В истории генераций набор остаётся под названием на момент их запуска. ' +
        'Только автор набора и администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или недопустимое название',
      [HttpStatus.CONFLICT]: 'Набор с таким названием уже есть',
    }),
  );
