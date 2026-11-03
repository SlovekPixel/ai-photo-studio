import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeletePhotoSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить фото из набора',
      description:
        'Файл удаляется из хранилища, фото — из набора; в ответе набор с новым числом фото и занятое место. ' +
        'Удаляют автор набора и администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_ERRORS,
      [HttpStatus.NOT_FOUND]: 'Набора или фото в нём нет',
    }),
  );
