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
        'В архив попадут выбранные результаты (fileIds) или, без них, все. Архив назван по названию генерации. ' +
        'Браузер качает архив по обычной ссылке — со своим прогрессом и прямо на диск, — ' +
        'а к ней не приложить заголовок с access-токеном. Скачать может любой вошедший.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]:
        'Набора или генерации в нём нет, у генерации нет результатов или выбранного результата в ней нет',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );
