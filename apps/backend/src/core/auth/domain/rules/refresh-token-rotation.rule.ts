import type { SessionType } from '~/core/auth/domain/types/session.type';

/**
 * - current — действующий токен, его можно ротировать;
 * - previous-in-grace — только что заменённый токен, которым параллельно воспользовалась другая вкладка;
 * - reused — старый или чужой токен: похоже на кражу, сессию нужно отозвать.
 */
export type RefreshTokenCheckType = 'current' | 'previous-in-grace' | 'reused';

export const checkRefreshTokenId = (
  session: SessionType,
  refreshTokenId: string,
  now: number,
  graceMs: number,
): RefreshTokenCheckType => {
  if (refreshTokenId === session.refreshTokenId) return 'current';

  const isPrevious = refreshTokenId === session.previousRefreshTokenId;
  const isInGrace =
    session.refreshRotatedAt !== undefined && now - session.refreshRotatedAt < graceMs;

  return isPrevious && isInGrace ? 'previous-in-grace' : 'reused';
};
