import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeleteUserSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить пользователя',
      description:
        'Учётная запись удаляется из БД, все сессии обрываются. Ник и место в лимите освобождаются.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Пользователь удалён' }),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.NOT_FOUND]: 'Пользователь не найден',
    }),
  );
