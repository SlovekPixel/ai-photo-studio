import { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import {
  SESSION_STORE_PORT,
  type ISessionStorePort,
} from '~/core/auth/application/ports/session-store.port';
import { checkRefreshTokenId } from '~/core/auth/domain/rules/refresh-token-rotation.rule';
import {
  getSessionDeadline,
  getSessionExpiresAt,
  isSessionExpired,
} from '~/core/auth/domain/rules/session-expiration.rule';
import type { SessionTimeoutsType, SessionType } from '~/core/auth/domain/types/session.type';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';

/** Сколько после ротации ещё принимается предыдущий refresh-токен (параллельный refresh из другой вкладки). */
export const REFRESH_REUSE_GRACE_MS = 10_000;

/**
 * Серверные сессии: создание, проверка с продлением idle-таймера, ротация refresh-токена и отзыв.
 * Где лежат сессии — решает SESSION_STORE_PORT; истёкшие оно удаляет само.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly timeouts: SessionTimeoutsType;
  private readonly maxSessionsPerUser: number;

  constructor(
    @Inject(SESSION_STORE_PORT)
    private readonly store: ISessionStorePort,
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
    private readonly admin: AdminPasswordService,
  ) {
    this.timeouts = {
      idleTimeoutMs: config.get('SESSION_IDLE_TIMEOUT'),
      maxLifetimeMs: config.get('SESSION_MAX_LIFETIME'),
    };
    this.maxSessionsPerUser = config.get('SESSION_MAX_PER_USER');
  }

  async create(user: AuthUserType, adminPasswordRevision?: string): Promise<SessionType> {
    const now = Date.now();
    const session: SessionType = {
      id: randomUUID(),
      user,
      ...(adminPasswordRevision ? { adminPasswordRevision } : {}),
      refreshTokenId: randomUUID(),
      createdAt: now,
      lastActivityAt: now,
    };

    await this.store.create(session, getSessionDeadline(session, this.timeouts));
    await this.evictExcessSessions(user.id);

    return session;
  }

  /** Активная сессия с продлённым idle-таймером или null. */
  async validate(id: string): Promise<SessionType | null> {
    const now = Date.now();
    const session = await this.findActive(id, now);
    if (!session) return null;

    const touched = { ...session, lastActivityAt: now };
    if (await this.update(touched, session)) return touched;

    // пока шла запись, сессию отозвали или параллельный refresh ротировал токен — проверяем заново
    return this.validate(id);
  }

  /**
   * Проверяет jti refresh-токена и выдаёт сессию с новым jti.
   * Повтор уже использованного токена — признак кражи: сессия отзывается целиком.
   */
  async rotateRefreshToken(id: string, refreshTokenId: string): Promise<SessionType | null> {
    const now = Date.now();
    const session = await this.findActive(id, now);
    if (!session) return null;

    switch (checkRefreshTokenId(session, refreshTokenId, now, REFRESH_REUSE_GRACE_MS)) {
      case 'current':
        return this.commitRefresh(session, refreshTokenId, {
          ...session,
          refreshTokenId: randomUUID(),
          previousRefreshTokenId: session.refreshTokenId,
          refreshRotatedAt: now,
          lastActivityAt: now,
        });

      case 'previous-in-grace':
        // другая вкладка уже обновила токен: отдаём действующий jti без новой ротации
        return this.commitRefresh(session, refreshTokenId, { ...session, lastActivityAt: now });

      case 'reused':
        this.logger.warn(
          `Повторное использование refresh-токена, сессия пользователя ${session.user.login} отозвана`,
        );
        await this.store.delete(id);
        return null;
    }
  }

  async revoke(id: string): Promise<void> {
    await this.store.delete(id);
  }

  /** Отзывает все сессии пользователя (блокировка, удаление) и возвращает их количество. */
  async revokeAllForUser(userId: string): Promise<number> {
    return this.store.deleteByUserId(userId);
  }

  getExpiresAt(session: SessionType): Date {
    return getSessionExpiresAt(session, this.timeouts);
  }

  private async findActive(id: string, now: number): Promise<SessionType | null> {
    const session = await this.store.findById(id);
    if (!session) return null;

    if (
      isSessionExpired(session, now, this.timeouts) ||
      (session.user.isAdmin &&
        !this.admin.isCurrent(session.user.login, session.adminPasswordRevision))
    ) {
      await this.store.delete(id);
      return null;
    }

    return session;
  }

  /** Записывает изменённую сессию, если после чтения read её не отозвали и не ротировали. */
  private update(next: SessionType, read: SessionType): Promise<boolean> {
    return this.store.update(next, read.refreshTokenId, getSessionDeadline(next, this.timeouts));
  }

  /**
   * Записывает результат refresh. Не записалось — параллельный refresh с тем же токеном (другая вкладка)
   * успел первым: решаем заново по свежей сессии. Теперь токен — предыдущий в grace-окне,
   * и вкладка получит тот же jti, что и победившая.
   */
  private async commitRefresh(
    read: SessionType,
    refreshTokenId: string,
    next: SessionType,
  ): Promise<SessionType | null> {
    if (await this.update(next, read)) return next;

    return this.rotateRefreshToken(read.id, refreshTokenId);
  }

  /**
   * Каждый вход — новая сессия. Без предела повторные входы одного пользователя
   * копили бы их бесконечно; сверх SESSION_MAX_PER_USER вытесняются самые старые.
   */
  private async evictExcessSessions(userId: string): Promise<void> {
    const sessions = await this.store.findByUserId(userId);
    const excess = sessions.length - this.maxSessionsPerUser;
    if (excess <= 0) return;

    await Promise.all(sessions.slice(0, excess).map(({ id }) => this.store.delete(id)));
  }
}
