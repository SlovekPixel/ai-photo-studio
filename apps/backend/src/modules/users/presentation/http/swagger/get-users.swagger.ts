import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetUsersSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Пользователи',
      description:
        'Первым — администратор (isAdmin: true): он живёт в env, у него нет даты создания, ' +
        'и его не заблокировать и не удалить. За ним — учётные записи от старых к новым: ник, описание, ' +
        'даты создания и последнего входа, блокировка.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(ADMIN_ERRORS),
  );
