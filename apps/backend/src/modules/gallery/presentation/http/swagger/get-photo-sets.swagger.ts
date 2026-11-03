import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PHOTO_STORAGE_LIMIT_GB } from 'constants/gallery';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetPhotoSetsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Наборы фото',
      description:
        'Все наборы по названию — они общие для всех вошедших: автор, число фото и объём. ' +
        `Плюс сколько места занято из ${PHOTO_STORAGE_LIMIT_GB} ГБ на все наборы.`,
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH_ERRORS),
  );
