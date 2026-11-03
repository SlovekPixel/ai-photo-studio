import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const EnableUserSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Разблокировать пользователя',
      description: 'Пользователь снова может войти со своим паролем. Повторный вызов безопасен.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Пользователь не найден',
    }),
  );
