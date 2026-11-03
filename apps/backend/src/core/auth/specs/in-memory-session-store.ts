import type { ISessionStorePort } from '~/core/auth/application/ports/session-store.port';
import type { SessionType } from '~/core/auth/domain/types/session.type';

interface StoredSessionType {
  session: SessionType;
  /** epoch ms, с которого сессии нет — как TTL в Redis */
  expiresAt: number;
}

/**
 * Хранилище сессий без Redis — для тестов: та же семантика, что у Redis-адаптера.
 * Срок проверяется при чтении, поэтому работает и с фейковыми таймерами.
 */
export class InMemorySessionStore implements ISessionStorePort {
  private readonly sessions = new Map<string, StoredSessionType>();

  /** Когда хранилище удалит сессию; null — её уже нет. */
  getExpiresAt(id: string): Date | null {
    const stored = this.findLive(id);

    return stored ? new Date(stored.expiresAt) : null;
  }

  async create(session: SessionType, expiresAt: Date): Promise<void> {
    this.sessions.set(session.id, { session, expiresAt: expiresAt.getTime() });
  }

  async findById(id: string): Promise<SessionType | null> {
    return this.findLive(id)?.session ?? null;
  }

  async findByUserId(userId: string): Promise<SessionType[]> {
    // Map хранит порядок вставки — старые сессии первыми
    return [...this.sessions.keys()].flatMap((id) => {
      const session = this.findLive(id)?.session;

      return session?.user.id === userId ? [session] : [];
    });
  }

  async update(
    session: SessionType,
    expectedRefreshTokenId: string,
    expiresAt: Date,
  ): Promise<boolean> {
    if (this.findLive(session.id)?.session.refreshTokenId !== expectedRefreshTokenId) return false;

    this.sessions.set(session.id, { session, expiresAt: expiresAt.getTime() });

    return true;
  }

  async delete(id: string): Promise<void> {
    this.sessions.delete(id);
  }

  async deleteByUserId(userId: string): Promise<number> {
    const sessions = await this.findByUserId(userId);

    for (const { id } of sessions) this.sessions.delete(id);

    return sessions.length;
  }

  private findLive(id: string): StoredSessionType | undefined {
    const stored = this.sessions.get(id);
    if (!stored || stored.expiresAt > Date.now()) return stored;

    this.sessions.delete(id);

    return undefined;
  }
}
