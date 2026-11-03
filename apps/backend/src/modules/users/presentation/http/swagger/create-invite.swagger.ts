import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MAX_ACTIVE_INVITES, MAX_USERS } from 'constants/users';
import { ADMIN_ERRORS } from '~/modules/users/presentation/http/swagger/admin-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CreateInviteSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Создать ссылку-приглашение',
      description:
        'Ссылка на заданный ник живёт INVITE_TTL (5 минут), потом бэкенд удаляет её. ' +
        'По ней пользователь сам задаёт пароль. Ссылка — /invite/<token>, токен показывается один раз. ' +
        `Одновременно действует не больше ${MAX_ACTIVE_INVITES} ссылки. ` +
        `Пользователей — не больше ${MAX_USERS}, считая администратора и неиспользованные ссылки.`,
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...ADMIN_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Ошибка валидации или зарезервированный ник (admin)',
      [HttpStatus.CONFLICT]:
        'Ник занят, уже есть действующая ссылка или достигнут лимит пользователей',
    }),
  );
