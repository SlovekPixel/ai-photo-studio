import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GENERATION_WORKFLOW_TITLES, type GenerationEditWorkflowName } from 'constants/generations';
import { START_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const StartResultEditSwagger = (workflow: GenerationEditWorkflowName, model: string) =>
  applyDecorators(
    ApiOperation({
      summary: `Запустить: ${GENERATION_WORKFLOW_TITLES[workflow]}`,
      description:
        `Точечная правка одного результата генерации: результат и промпт уходят в ${model}. ` +
        'Правленый файл ложится в папку той же генерации рядом с исходным — <имя>_edit1.png, ' +
        'следующая правка — _edit2; исходный результат не меняется. ' +
        'Править может автор генерации или администратор, когда она закончилась. ' +
        'Правка встаёт в очередь, как любая генерация, и видна в истории; ' +
        'ход — в GET /api/generations/jobs/{id}/events. У пользователя одна генерация в очереди или в работе.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...START_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Ошибка в полях, генерации или результата уже нет',
      [HttpStatus.FORBIDDEN]: 'Генерация чужая: править её результаты могут автор и администратор',
      [HttpStatus.NOT_FOUND]: 'Генерации нет',
      [HttpStatus.CONFLICT]:
        'Правимая генерация ещё идёт или у пользователя уже есть генерация в очереди или в работе',
    }),
  );
