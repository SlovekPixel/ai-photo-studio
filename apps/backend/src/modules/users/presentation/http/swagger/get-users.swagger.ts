import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetUsersSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Пользователи',
      description:
        'Учётные записи от старых к новым: ник, описание, даты создания и последнего входа, блокировка. ' +
        'Администратор живёт в env и в список не входит.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(ADMIN_ERRORS),
  );
