import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/yandex-disk/presentation/http/swagger/yandex-disk-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetYandexDiskStatusSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Подключён ли Яндекс Диск',
      description:
        'Задан ли токен в «Настройках». Без него кнопка выгрузки на сайте неактивна. ' +
        'Сам токен наружу не отдаётся.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH_ERRORS),
  );
