import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DisableUserSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Заблокировать пользователя',
      description:
        'Все сессии пользователя обрываются сразу, войти он больше не сможет (403). Повторный вызов безопасен.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Пользователь не найден',
    }),
  );
