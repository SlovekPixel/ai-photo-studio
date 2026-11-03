/** Сколько всего пользователей, включая администратора. Неиспользованная ссылка-приглашение тоже занимает место. */
export const MAX_USERS = 10;

/** Сколько ссылок-приглашений может действовать одновременно — защита от спама ссылками. */
export const MAX_ACTIVE_INVITES = 1;

export const USER_LOGIN_MIN_LENGTH = 3;
export const USER_LOGIN_MAX_LENGTH = 32;
/** Латиница, цифры, точка, дефис и подчёркивание. Ники сравниваются без учёта регистра. */
export const USER_LOGIN_PATTERN = /^[a-zA-Z0-9._-]+$/;
/** Ники, которые нельзя выдать пользователю, в нижнем регистре. */
export const RESERVED_LOGINS: readonly string[] = ['admin'];

export const USER_DESCRIPTION_MAX_LENGTH = 200;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
