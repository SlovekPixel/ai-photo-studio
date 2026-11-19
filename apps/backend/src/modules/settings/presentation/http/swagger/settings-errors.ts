import { HttpStatus } from '@nestjs/common';

/** «Настройки» — только для администратора. */
export const ADMIN_ERRORS = {
  [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
  [HttpStatus.FORBIDDEN]: 'Доступно только администратору',
} as const;
