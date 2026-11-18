import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PHOTO_DELETE_BATCH_MAX_FILES } from 'constants/gallery';
import { MANAGE_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeletePhotosSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить отобранные фото набора',
      description:
        `До ${PHOTO_DELETE_BATCH_MAX_FILES} фото за запрос. Файлы стираются из S3, место освобождается; ` +
        'фото, которых уже нет, пропускаются. Если фото стоит исходником в генерации, которая ещё не дошла ' +
        'до него, эта задача упадёт с причиной «Фото пропало из хранилища». Только администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(MANAGE_ERRORS),
  );
