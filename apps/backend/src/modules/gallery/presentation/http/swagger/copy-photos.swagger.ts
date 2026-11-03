import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PHOTO_COPY_BATCH_MAX_FILES } from 'constants/gallery';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CopyPhotosSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Скопировать фото другого набора в этот',
      description:
        'Новый набор из отобранных фото: фронт создаёт пустой набор (POST /api/photo-sets) и копирует ' +
        `в него фото частями до ${PHOTO_COPY_BATCH_MAX_FILES}. Объекты копирует само хранилище — ` +
        'в папку этого набора, с теми же именами. Лимиты — как у загрузки; фото с занятым именем ' +
        'и пропавшие из исходного набора приходят в rejected.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный запрос или копирование в тот же набор',
      [HttpStatus.NOT_FOUND]: 'Нет набора, куда копируют, или набора, откуда',
      [HttpStatus.CONFLICT]: 'Превышен лимит фото в наборе или общий объём',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено или недоступно',
    }),
  );
