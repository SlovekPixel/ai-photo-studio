import { applyDecorators } from '@nestjs/common';
import { ApiCookieAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const LogoutSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Выход',
      description: 'Отзывает сессию по refresh-cookie и удаляет cookie. Отвечает 204 всегда.',
    }),
    ApiCookieAuth(),
    ApiNoContentResponse({ description: 'Сессия завершена' }),
    ...ApiDefaultErrorsResponse(),
  );
