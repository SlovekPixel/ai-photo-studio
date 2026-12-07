import type { AuthUserType } from 'types/auth';

/** Результат проверки логина и пароля. */
export type CredentialsCheckType =
  | { status: 'valid'; user: AuthUserType; adminPasswordRevision?: string }
  | { status: 'invalid' }
  /** Пароль верный, но учётную запись заблокировал администратор. */
  | { status: 'disabled' };
