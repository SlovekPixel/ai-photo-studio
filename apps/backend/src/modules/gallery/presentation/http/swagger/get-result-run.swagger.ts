import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetResultRunSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Результаты генерации в наборе',
      description:
        'Файлы из results/<папка генерации>/ набора по пути внутри папки. ' +
        'Сами файлы — GET /api/photo-sets/{id}/runs/{runId}/files/{fileId}.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Набора или генерации в нём нет',
    }),
  );
