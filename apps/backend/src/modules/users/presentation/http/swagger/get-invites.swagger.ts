import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetInvitesSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Действующие ссылки-приглашения',
      description:
        'Без токенов — они показываются один раз при создании. Каждая ссылка занимает место в лимите пользователей.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(ADMIN_ERRORS),
  );
