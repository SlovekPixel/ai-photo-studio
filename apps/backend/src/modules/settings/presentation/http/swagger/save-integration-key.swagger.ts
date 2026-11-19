import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ADMIN_ERRORS } from '~/modules/settings/presentation/http/swagger/settings-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const SaveIntegrationKeySwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Задать или заменить ключ сервиса',
      description:
        'Ключ сначала проверяется в самом сервисе: Comfy Cloud — чтением очереди (кредиты не тратятся), ' +
        'Яндекс Диск — созданием папки ai_photo_studio и чтением её содержимого. Не принят или сервис ' +
        'не ответил — ключ не сохраняется, прежний остаётся. Принятый хранится зашифрованным и действует сразу.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Неизвестный сервис, пустой ключ или сервис его не принял',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Сервис не ответил — ключ не сохранён',
    }),
  );
