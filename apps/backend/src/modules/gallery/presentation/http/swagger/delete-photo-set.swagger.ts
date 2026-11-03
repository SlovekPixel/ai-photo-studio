import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeletePhotoSetSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить набор',
      description:
        'Файлы и опись удаляются, место освобождается, название снова свободно. ' +
        'Только автор набора и администратор.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Набор удалён' }),
    ...ApiDefaultErrorsResponse(MANAGE_ERRORS),
  );
