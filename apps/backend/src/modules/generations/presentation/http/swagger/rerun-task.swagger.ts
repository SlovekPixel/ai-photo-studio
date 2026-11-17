import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import {
  MANAGE_JOB_ERRORS,
  START_ERRORS,
} from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RerunTaskSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Перезапустить задачу генерации с другим промптом',
      description:
        'Одна задача закончившейся генерации ещё раз: тот же сценарий, те же фото наборов и изображения формы, ' +
        'та же ветка шаблона — меняется только промпт. Новый результат ложится в папку этой генерации ' +
        'рядом с прежним (у NBP — следующий номер _00002_, у GPT — _2 перед расширением); прежний не трогается. ' +
        'Перезапуск — отдельная генерация того же сценария: встаёт в очередь, у пользователя одна за раз, ' +
        'в истории у неё rerunOf. Перезапуск перезапуска — снова та же задача исходной генерации. ' +
        'Только автор генерации и администратор. Ответ приходит сразу; ход — в GET /api/generations/jobs/{id}/events.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...START_ERRORS,
      ...MANAGE_JOB_ERRORS,
      [HttpStatus.BAD_REQUEST]:
        'Некорректный ID, номер задачи или промпт; у сценария нет промпта; фото задачи уже нет в наборе',
      [HttpStatus.NOT_FOUND]: 'Генерации или задачи в ней нет',
      [HttpStatus.FORBIDDEN]:
        'Генерация чужая: перезапускать её задачи могут автор и администратор',
      [HttpStatus.CONFLICT]:
        'Генерация ещё не закончилась или у пользователя уже есть генерация в очереди или в работе',
    }),
  );
