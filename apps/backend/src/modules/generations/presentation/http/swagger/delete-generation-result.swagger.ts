import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MANAGE_JOB_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeleteGenerationResultSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить один результат генерации',
      description:
        'Файл удаляется из папки генерации в results/ набора, место освобождается, архив собирается уже без него. ' +
        'Задача в истории остаётся с пометкой result.deleted. Так удаляют и из галереи, и из истории. ' +
        'В ответе — папка генерации и набор с новыми числами и занятое место; filesCount = 0 — в галерее генерации больше нет. ' +
        'Только автор и администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...MANAGE_JOB_ERRORS,
      [HttpStatus.NOT_FOUND]: 'Генерации или результата в ней нет',
    }),
  );
