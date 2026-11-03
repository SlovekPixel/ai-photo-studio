import type { SessionTimeoutsType, SessionType } from '~/core/auth/domain/types/session.type';

export const isSessionExpired = (
  session: SessionType,
  now: number,
  { idleTimeoutMs, maxLifetimeMs }: SessionTimeoutsType,
): boolean =>
  now - session.lastActivityAt >= idleTimeoutMs || now - session.createdAt >= maxLifetimeMs;

export const getSessionExpiresAt = (session: SessionType, { maxLifetimeMs }: SessionTimeoutsType) =>
  new Date(session.createdAt + maxLifetimeMs);

/** Когда сессия истечёт, если активности больше не будет: по простою или по максимальному сроку — что раньше. */
export const getSessionDeadline = (
  session: SessionType,
  { idleTimeoutMs, maxLifetimeMs }: SessionTimeoutsType,
): Date =>
  new Date(Math.min(session.lastActivityAt + idleTimeoutMs, session.createdAt + maxLifetimeMs));
