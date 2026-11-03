import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetGenerationJobSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Генерация со всеми задачами',
      description:
        'У каждой задачи — что ушло на вход (фото наборов, изображения формы, свой промпт у воронки) ' +
        'и какой файл получился. Видят все вошедшие.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(JOB_ERRORS),
  );
