import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const DeleteResultFileSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить один результат генерации',
      description:
        'Файл удаляется из хранилища и из папки генерации: архив результатов собирается уже без него. ' +
        'В ответе генерация и набор с новыми числами и занятое место; filesCount = 0 — в галерее генерации больше нет, ' +
        'в истории она остаётся. Удаляют автор генерации и администратор.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
      [HttpStatus.FORBIDDEN]:
        'Генерация чужая: удалять её результаты может автор или администратор',
      [HttpStatus.NOT_FOUND]: 'Генерации в наборе или результата в ней нет',
    }),
  );
