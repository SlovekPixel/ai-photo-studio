import type { FormRule } from 'antd';
import {
  RESERVED_LOGINS,
  USER_DESCRIPTION_MAX_LENGTH,
  USER_LOGIN_MAX_LENGTH,
  USER_LOGIN_MIN_LENGTH,
  USER_LOGIN_PATTERN,
} from 'constants/users';

export const DATE_TIME_FORMAT = 'DD.MM.YYYY HH:mm';

// Те же правила и тексты, что у бэкенда (packages/constants): ошибку видно до отправки,
// а бэкенд всё равно перепроверяет — фронту на слово не верит.
export const LOGIN_RULES: FormRule[] = [
  { required: true, message: 'Введите ник' },
  { min: USER_LOGIN_MIN_LENGTH, message: `Ник — не короче ${USER_LOGIN_MIN_LENGTH} символов` },
  { max: USER_LOGIN_MAX_LENGTH, message: `Ник — не длиннее ${USER_LOGIN_MAX_LENGTH} символов` },
  {
    pattern: USER_LOGIN_PATTERN,
    message: 'Только латинские буквы, цифры, точка, дефис и подчёркивание',
  },
  {
    validator: async (_, value: string | undefined) => {
      if (value && RESERVED_LOGINS.includes(value.toLowerCase()))
        throw new Error('Этот ник зарезервирован');
    },
  },
];

export const DESCRIPTION_RULES: FormRule[] = [
  { required: true, whitespace: true, message: 'Введите описание' },
  {
    max: USER_DESCRIPTION_MAX_LENGTH,
    message: `Описание — не длиннее ${USER_DESCRIPTION_MAX_LENGTH} символов`,
  },
];
