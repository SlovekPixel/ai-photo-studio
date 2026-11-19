import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/settings/presentation/http/swagger/settings-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetIntegrationsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Ключи сервисов',
      description:
        'Задан ли ключ ComfyUI и токен Яндекс Диска, когда и кем изменены. Сами ключи с сервера не уходят.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(ADMIN_ERRORS),
  );
