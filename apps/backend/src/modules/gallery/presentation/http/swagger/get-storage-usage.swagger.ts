import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PHOTO_STORAGE_LIMIT_GB } from 'constants/gallery';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetStorageUsageSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Занятое место в хранилище',
      description:
        `Фото всех наборов и файлы генераций (результаты и изображения форм) из ${PHOTO_STORAGE_LIMIT_GB} ГБ — ` +
        'то же число, что ограничивает загрузку, копирование и результаты. Для шкалы в шапке: без списка наборов.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH_ERRORS),
  );
