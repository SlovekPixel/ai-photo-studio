import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RevokeInviteSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Отозвать ссылку-приглашение',
      description: 'Ссылка перестаёт работать сразу, место в лимите освобождается.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Ссылка отозвана' }),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.NOT_FOUND]: 'Действующей ссылки на этот ник нет',
    }),
  );
