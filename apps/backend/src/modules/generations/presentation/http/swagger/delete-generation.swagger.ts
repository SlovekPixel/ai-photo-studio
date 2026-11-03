import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { MANAGE_JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeleteGenerationSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить генерацию',
      description:
        'Из истории — вместе с её папкой в results/ набора и изображениями формы; место освобождается. ' +
        'Только закончившуюся. Только автор и администратор.',
    }),
    ApiBearerAuth(),
    ApiNoContentResponse({ description: 'Генерация удалена' }),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_JOB_ERRORS,
      [HttpStatus.CONFLICT]: 'Генерация ещё в очереди или в работе',
    }),
  );
