import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CheckInviteSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Проверить ссылку-приглашение',
      description:
        'Для страницы регистрации: ник и срок действия ссылки. Токен — в теле, а не в URL: URL пишется в журнал.',
    }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Нет токена',
      [HttpStatus.NOT_FOUND]: 'Ссылка недействительна или устарела',
      [HttpStatus.TOO_MANY_REQUESTS]: 'Больше 10 запросов в минуту с одного IP',
    }),
  );
