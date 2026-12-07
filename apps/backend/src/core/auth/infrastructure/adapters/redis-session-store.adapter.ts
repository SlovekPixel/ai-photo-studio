import { Injectable } from '@nestjs/common';
import { authUserSchema } from 'types/auth/schemas';
import { z } from 'zod';
import type { ISessionStorePort } from '~/core/auth/application/ports/session-store.port';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';

const sessionKey = (id: string) => `session:${id}`;
/** ID сессий пользователя, score — время создания: для вытеснения старых и отзыва всех сразу. */
const userSessionsKey = (userId: string) => `user-sessions:${userId}`;

// Сессии переживают деплой: запись в старом формате считается отсутствующей — пользователь войдёт заново
const storedSessionSchema = z.object({
  id: z.string(),
  user: authUserSchema,
  adminPasswordRevision: z.string().optional(),
  refreshTokenId: z.string(),
  previousRefreshTokenId: z.string().optional(),
  refreshRotatedAt: z.number().optional(),
  createdAt: z.number(),
  lastActivityAt: z.number(),
}) satisfies z.ZodType<SessionType>;

const parseSession = (raw: string | null): SessionType | null => {
  if (raw === null) return null;

  try {
    const result = storedSessionSchema.safeParse(JSON.parse(raw));

    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

/** TTL относительный: часы бэкенда и Redis могут расходиться. */
const toTtlMs = (expiresAt: Date) => Math.max(1, expiresAt.getTime() - Date.now());

// Индекс сессий пользователя (KEYS[2]) живёт, пока жива хоть одна из них: его TTL только растёт до TTL записи (ARGV[2])
const EXTEND_USER_SESSIONS_TTL = `
if redis.call('PTTL', KEYS[2]) < tonumber(ARGV[2]) then redis.call('PEXPIRE', KEYS[2], ARGV[2]) end`;

// KEYS: сессия, сессии пользователя. ARGV: запись, TTL в мс, время создания, ID сессии
const CREATE_SCRIPT = `
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
redis.call('ZADD', KEYS[2], ARGV[3], ARGV[4])
${EXTEND_USER_SESSIONS_TTL}`;

// KEYS: сессия, сессии пользователя. ARGV: запись, TTL в мс, ожидаемый jti refresh-токена
const UPDATE_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if not current then return 0 end
local ok, stored = pcall(cjson.decode, current)
if not ok or type(stored) ~= 'table' or stored.refreshTokenId ~= ARGV[3] then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
${EXTEND_USER_SESSIONS_TTL}
return 1`;

/**
 * Сессии в Redis: переживают рестарт и деплой бэкенда. Каждая — JSON с TTL до момента,
 * когда она истечёт без активности; продление активностью сдвигает TTL.
 * Условные записи — Lua-скриптами: Redis выполняет скрипт целиком, параллельный запрос не вклинится.
 */
@Injectable()
export class RedisSessionStoreAdapter implements ISessionStorePort {
  constructor(private readonly connection: RedisConnection) {}

  async create(session: SessionType, expiresAt: Date): Promise<void> {
    await this.connection.run((redis) =>
      redis.eval(
        CREATE_SCRIPT,
        2,
        sessionKey(session.id),
        userSessionsKey(session.user.id),
        JSON.stringify(session),
        toTtlMs(expiresAt),
        session.createdAt,
        session.id,
      ),
    );
  }

  async findById(id: string): Promise<SessionType | null> {
    return parseSession(await this.connection.run((redis) => redis.get(sessionKey(id))));
  }

  async findByUserId(userId: string): Promise<SessionType[]> {
    const key = userSessionsKey(userId);

    return this.connection.run(async (redis) => {
      // по возрастанию score — в порядке создания
      const ids = await redis.zrange(key, 0, -1);
      if (ids.length === 0) return [];

      const raws = await redis.mget(ids.map(sessionKey));
      // истёкшие и отозванные по одной сессии из индекса убираются здесь
      const gone = ids.filter((_, index) => raws[index] === null);
      if (gone.length > 0) await redis.zrem(key, ...gone);

      return raws.flatMap((raw) => parseSession(raw) ?? []);
    });
  }

  async update(
    session: SessionType,
    expectedRefreshTokenId: string,
    expiresAt: Date,
  ): Promise<boolean> {
    const updated = await this.connection.run((redis) =>
      redis.eval(
        UPDATE_SCRIPT,
        2,
        sessionKey(session.id),
        userSessionsKey(session.user.id),
        JSON.stringify(session),
        toTtlMs(expiresAt),
        expectedRefreshTokenId,
      ),
    );

    return updated === 1;
  }

  async delete(id: string): Promise<void> {
    // из индекса пользователя её уберёт findByUserId
    await this.connection.run((redis) => redis.del(sessionKey(id)));
  }

  async deleteByUserId(userId: string): Promise<number> {
    const key = userSessionsKey(userId);

    return this.connection.run(async (redis) => {
      const ids = await redis.zrange(key, 0, -1);
      if (ids.length === 0) return 0;

      // del считает только ещё живые сессии
      const removed = await redis.del(...ids.map(sessionKey));
      await redis.zrem(key, ...ids);

      return removed;
    });
  }
}
