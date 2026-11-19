import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/yandex-disk/presentation/http/swagger/yandex-disk-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetDiskUploadsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Свои выгрузки на Яндекс Диск',
      description:
        'За последние сутки, новые первыми, не больше 20: сколько выгружено, что не выгрузилось и почему. ' +
        'Сайт опрашивает список, пока есть идущие выгрузки, — и после перезагрузки страницы.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH_ERRORS),
  );
