import type { SessionType } from '~/core/auth/domain/types/session.type';

export const SESSION_STORE_PORT = Symbol('ISessionStorePort');

/**
 * Хранилище сессий. Каждая сессия хранится до expiresAt, переданного при последней записи, —
 * потом хранилище удаляет её само, и она ниоткуда не находится.
 */
export interface ISessionStorePort {
  create(session: SessionType, expiresAt: Date): Promise<void>;
  findById(id: string): Promise<SessionType | null>;
  /** Сессии пользователя в порядке создания. */
  findByUserId(userId: string): Promise<SessionType[]>;
  /**
   * Перезаписывает сессию, если она ещё есть и её refresh-токен всё ещё expectedRefreshTokenId.
   * Проверка и запись — одна операция: отозванная параллельным запросом сессия не воскреснет,
   * а параллельная ротация refresh-токена не затрётся. false — ничего не записано.
   */
  update(session: SessionType, expectedRefreshTokenId: string, expiresAt: Date): Promise<boolean>;
  delete(id: string): Promise<void>;
  /** Удаляет все сессии пользователя и возвращает их количество. */
  deleteByUserId(userId: string): Promise<number>;
}
