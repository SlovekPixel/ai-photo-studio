import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces } from '@nestjs/swagger';
import { IMAGE_MIME_TYPES } from 'constants/images';
import { JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetGenerationInputSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Изображение из формы запуска',
      description:
        'Базовое изображение обложек или изображение воронки — то, что было на входе. ' +
        'Кэшируется браузером, как фото набора.',
    }),
    ApiBearerAuth(),
    ApiProduces(...IMAGE_MIME_TYPES),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
    ...ApiDefaultErrorsResponse({
      ...JOB_ERRORS,
      [HttpStatus.NOT_FOUND]: 'Генерации нет, у неё нет такого изображения или файл уже удалён',
    }),
  );
