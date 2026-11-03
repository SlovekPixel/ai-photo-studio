import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse } from '@nestjs/swagger';
import { JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const WatchGenerationJobSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Ход генерации (Server-Sent Events)',
      description:
        'Событие snapshot — генерация целиком, затем update — сводка и изменившиеся задачи по индексу. ' +
        'Комментарий «ping» — раз в 15 секунд. Поток закрывается, когда генерация закончилась, ' +
        'и не позже срока access-токена — тогда клиент переподключается и получает свежий snapshot.',
    }),
    ApiBearerAuth(),
    ApiProduces('text/event-stream'),
    ApiResponse({ status: HttpStatus.OK, description: 'Поток событий text/event-stream' }),
    ...ApiDefaultErrorsResponse(JOB_ERRORS),
  );
