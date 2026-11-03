import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const LoginSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Вход по логину и паролю',
      description:
        'Создаёт серверную сессию. Access JWT возвращается в теле, refresh JWT — в httpOnly cookie `refresh_token`. ' +
        'Три неудачные попытки за 10 минут блокируют IP на 10 минут. С одного IP — не больше 10 попыток в минуту.',
    }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Ошибка валидации',
      [HttpStatus.UNAUTHORIZED]: 'Неверный логин или пароль (в details — номер попытки)',
      [HttpStatus.TOO_MANY_REQUESTS]:
        'IP заблокирован после неудачных попыток или слишком много запросов',
    }),
  );
