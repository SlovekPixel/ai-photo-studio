import { HttpStatus } from '@nestjs/common';

export const AUTH_ERRORS = {
  [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
} as const;

export const SET_ERRORS = {
  ...AUTH_ERRORS,
  [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
  [HttpStatus.NOT_FOUND]: 'Набора нет',
} as const;

/** Догрузить фото, переименовать и удалить набор могут только его автор и администратор. */
export const MANAGE_ERRORS = {
  ...SET_ERRORS,
  [HttpStatus.FORBIDDEN]: 'Набор чужой: менять его может автор или администратор',
} as const;
