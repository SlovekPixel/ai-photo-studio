import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetMeSwagger = () =>
  applyDecorators(
    ApiOperation({ summary: 'Текущий пользователь' }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.UNAUTHORIZED]: 'Токен недействителен или сессия истекла',
    }),
  );
