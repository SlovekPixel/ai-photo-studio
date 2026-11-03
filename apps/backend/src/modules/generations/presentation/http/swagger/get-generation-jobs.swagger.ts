import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetGenerationJobsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'История генераций',
      description:
        'Генерации всех пользователей постранично, новые первыми, без списка задач: ' +
        'кто запустил, сколько задач всего и сколько удалось. Хранятся, пока их не удалят. ' +
        'mine=true — только свои.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({ ...AUTH_ERRORS, [HttpStatus.BAD_REQUEST]: 'Ошибка в фильтрах' }),
  );
