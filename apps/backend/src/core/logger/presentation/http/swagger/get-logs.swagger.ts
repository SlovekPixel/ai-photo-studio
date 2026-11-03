import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetLogsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Журнал постранично',
      description:
        'HTTP-запросы и события безопасности за последние 36 часов: поиск по подстроке, период «с/до», ' +
        'сортировка по времени. Только для администратора.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Ошибка валидации параметров',
      [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
      [HttpStatus.FORBIDDEN]: 'Доступно только администратору',
    }),
  );
