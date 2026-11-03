import { RESERVED_LOGINS } from 'constants/users';

/** Ники сравниваются без учёта регистра: Maria и maria — один пользователь. */
export const normalizeLogin = (login: string): string => login.toLowerCase();

export const isSameLogin = (a: string, b: string): boolean =>
  normalizeLogin(a) === normalizeLogin(b);

/** Ник нельзя выдать пользователю: он зарезервирован или совпадает с ником администратора из env. */
export const isReservedLogin = (login: string, adminLogin: string): boolean =>
  RESERVED_LOGINS.includes(normalizeLogin(login)) || isSameLogin(login, adminLogin);
