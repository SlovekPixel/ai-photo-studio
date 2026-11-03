import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RefreshSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Обновить access-токен',
      description:
        'По refresh-cookie выдаёт новый access JWT и ротирует refresh. Продлевает сессию по активности, но не дольше её максимального срока.',
    }),
    ApiCookieAuth(),
    ...ApiDefaultErrorsResponse({ [HttpStatus.UNAUTHORIZED]: 'Сессия истекла или отозвана' }),
  );
