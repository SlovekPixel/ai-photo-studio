import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const ActivitySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Отметить активность пользователя',
      description:
        'Продлевает сессию по idle-таймауту, когда пользователь работает в интерфейсе без запросов к API.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Активность засчитана' }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.UNAUTHORIZED]: 'Токен недействителен или сессия истекла',
    }),
  );
