import type { AuthUserType } from 'types/auth';

/** Серверная сессия — источник правды. JWT лишь ссылаются на неё через sid. */
export interface SessionType {
  id: string;
  user: AuthUserType;
  /** У администратора меняется со сменой пароля. */
  adminPasswordRevision?: string;
  /** jti действующего refresh-токена. Каждый refresh выдаёт новый, старый перестаёт работать. */
  refreshTokenId: string;
  /** jti предыдущего refresh-токена: ещё недолго принимается после ротации (параллельные вкладки). */
  previousRefreshTokenId?: string;
  /** epoch ms последней ротации */
  refreshRotatedAt?: number;
  /** epoch ms */
  createdAt: number;
  /** epoch ms, сдвигается при каждом авторизованном запросе и refresh */
  lastActivityAt: number;
}

export interface SessionTimeoutsType {
  /** Сколько сессия живёт без активности. */
  idleTimeoutMs: number;
  /** Абсолютный предел жизни сессии, даже при постоянной активности. */
  maxLifetimeMs: number;
}
