import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import {
  MANAGE_JOB_ERRORS,
  START_ERRORS,
} from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RerunTasksSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Перезапустить выбранные задачи генерации с другим промптом',
      description:
        'Выбранные задачи закончившейся генерации ещё раз: тот же сценарий, те же фото наборов и изображения ' +
        'формы, та же ветка шаблона у каждой — меняется только промпт, общий для всех. Новые результаты ложатся ' +
        'в папку этой генерации рядом с прежними (у NBP — следующий номер _00002_, у GPT — _2 перед ' +
        'расширением); прежние не трогаются. Перезапуск — одна отдельная генерация того же сценария со своим ' +
        'названием: встаёт в очередь, у пользователя одна за раз, в истории у неё rerunOf. Перезапуск ' +
        'перезапуска — снова те же задачи исходной генерации. ' +
        'Только автор генерации и администратор. Ответ приходит сразу; ход — в GET /api/generations/jobs/{id}/events.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...START_ERRORS,
      ...MANAGE_JOB_ERRORS,
      [HttpStatus.BAD_REQUEST]:
        'Некорректный ID, номера задач или промпт; у сценария нет промпта; фото задачи уже нет в наборе',
      [HttpStatus.NOT_FOUND]: 'Генерации или одной из задач в ней нет',
      [HttpStatus.FORBIDDEN]:
        'Генерация чужая: перезапускать её задачи могут автор и администратор',
      [HttpStatus.CONFLICT]:
        'Генерация ещё не закончилась или у пользователя уже есть генерация в очереди или в работе',
    }),
  );
