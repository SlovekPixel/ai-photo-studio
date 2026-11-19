import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/settings/presentation/http/swagger/settings-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeleteIntegrationKeySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить ключ сервиса',
      description:
        'Без ключа ComfyUI генерация недоступна, без токена Яндекс Диска — выгрузка. Идущая генерация ' +
        'или выгрузка остановится на следующем запросе к сервису с понятной причиной.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Неизвестный сервис',
    }),
  );
