import { HttpStatus } from '@nestjs/common';

export const AUTH_ERRORS = {
  [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
} as const;
