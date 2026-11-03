import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CreateResultRunArchiveTicketSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Пропуск на скачивание архива результатов',
      description:
        'Одноразовый пропуск на минуту для GET /api/photo-sets/{id}/runs/{runId}/archive?ticket=…. ' +
        'Браузер качает архив по обычной ссылке — со своим прогрессом и прямо на диск, — ' +
        'а к ней не приложить заголовок с access-токеном. Скачать может любой вошедший.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Набора или генерации в нём нет, или у генерации нет результатов',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );
