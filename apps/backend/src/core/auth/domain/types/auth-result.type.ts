import type { AuthUserType } from 'types/auth';

export interface IssuedTokensType {
  accessToken: string;
  refreshToken: string;
  /** Абсолютный конец сессии: до него живут refresh-токен и cookie. */
  sessionExpiresAt: Date;
}

/** Результат login/refresh. Как отдать его клиенту (тело, cookie) — решает presentation. */
export interface AuthResultType extends IssuedTokensType {
  user: AuthUserType;
}
