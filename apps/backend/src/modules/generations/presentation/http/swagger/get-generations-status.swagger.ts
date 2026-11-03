import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetGenerationsStatusSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Готовность к генерации',
      description:
        'Задан ли COMFYUI_API_KEY и принимает ли его Comfy Cloud (принятый ключ больше не проверяется, ' +
        'кредиты не тратятся), отвечает ли очередь генераций в Redis (проверяется каждый раз).',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH_ERRORS),
  );
