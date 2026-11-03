import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SET_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetPhotoSetSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Набор со списком фото и генераций',
      description:
        'Фото по имени файла и генерации, сохранившие результаты в results/ набора, — новые первыми. ' +
        'Файлы фото — GET /api/photo-sets/{id}/photos/{photoId}, результаты — /runs/{runId}.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(SET_ERRORS),
  );
