import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const RegisterSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Зарегистрироваться по ссылке',
      description:
        'Пользователь задаёт пароль для ника из ссылки. Ссылка одноразовая и после регистрации сгорает. ' +
        'Сессию не создаёт — дальше обычный вход.',
    }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Короткий пароль или пароли не совпадают',
      [HttpStatus.NOT_FOUND]: 'Ссылка недействительна или устарела',
      [HttpStatus.TOO_MANY_REQUESTS]: 'Больше 10 запросов в минуту с одного IP',
      [HttpStatus.CONFLICT]: 'Ник уже занят или достигнут лимит пользователей',
    }),
  );
