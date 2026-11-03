import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MANAGE_JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const StopGenerationSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Остановить генерацию',
      description:
        'Генерация в очереди снимается с неё сразу (статус stopped, задачи не запущены). ' +
        'Идущая останавливается мягко: задачи, которые уже в работе, дорабатывают и сохраняют результат, ' +
        'новые не начинаются (статус stopping, затем stopped). Повторный вызов безопасен. ' +
        'Только автор и администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(MANAGE_JOB_ERRORS),
  );
