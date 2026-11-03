import { HttpStatus } from '@nestjs/common';

/** Ошибки любого эндпоинта управления пользователями: они только для администратора. */
export const ADMIN_ERRORS = {
  [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
  [HttpStatus.FORBIDDEN]: 'Доступно только администратору',
} as const;
