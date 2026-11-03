import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import { RedisSessionStoreAdapter } from '~/core/auth/infrastructure/adapters/redis-session-store.adapter';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import { flushTestRedis, getTestRedisUrl } from '~/shared/test-utils/test-redis';

const TEST_REDIS_URL = getTestRedisUrl(14);
const redisReachable = await flushTestRedis(TEST_REDIS_URL);

const MINUTE = 60_000;
const SHORT_TTL_MS = 100;

const maria = { id: 'maria-id', login: 'maria', isAdmin: false };
const admin = { id: 'admin', login: 'admin', isAdmin: true };

let lastCreatedAt = Date.now();

const createSession = (user = maria): SessionType => {
  // у каждой сессии своё время создания: индекс пользователя упорядочен по нему
  const createdAt = ++lastCreatedAt;

  return {
    id: randomUUID(),
    user,
    refreshTokenId: randomUUID(),
    createdAt,
    lastActivityAt: createdAt,
  };
};

const inMs = (ms: number) => new Date(Date.now() + ms);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Настоящий Redis (docker compose up -d); без него тест пропускается. */
describe.skipIf(!redisReachable)('RedisSessionStoreAdapter', () => {
  const connection = new RedisConnection(createConfigStub({ REDIS_URL: TEST_REDIS_URL }));
  const store = new RedisSessionStoreAdapter(connection);
  // напрямую — посмотреть TTL и индекс, подложить испорченную запись
  const redis = new Redis(TEST_REDIS_URL, { keyPrefix: 'ai-photo-studio:', lazyConnect: true });

  beforeEach(async () => {
    await flushTestRedis(TEST_REDIS_URL);
  });

  afterAll(async () => {
    connection.onModuleDestroy();
    redis.disconnect();
    await flushTestRedis(TEST_REDIS_URL);
  });

  it('Должен находить сессию по ID и сессии пользователя в порядке создания', async () => {
    const first = createSession();
    const foreign = createSession(admin);
    const second = createSession();

    for (const session of [second, foreign, first]) await store.create(session, inMs(MINUTE));

    await expect(store.findById(first.id)).resolves.toEqual(first);
    await expect(store.findById('unknown')).resolves.toBeNull();
    await expect(store.findByUserId(maria.id)).resolves.toEqual([first, second]);
    await expect(store.findByUserId('nobody')).resolves.toEqual([]);
  });

  it('Должен удалять сессию в срок и убирать её из индекса пользователя', async () => {
    const short = createSession();
    const long = createSession();
    await store.create(short, inMs(SHORT_TTL_MS));
    await store.create(long, inMs(MINUTE));

    await wait(SHORT_TTL_MS * 2);

    await expect(store.findById(short.id)).resolves.toBeNull();
    await expect(store.findByUserId(maria.id)).resolves.toEqual([long]);
    await expect(redis.zrange(`user-sessions:${maria.id}`, 0, -1)).resolves.toEqual([long.id]);
  });

  it('Должен держать индекс пользователя, пока жива самая долгая из его сессий', async () => {
    const long = createSession();
    const short = createSession();
    await store.create(long, inMs(10 * MINUTE));
    await store.create(short, inMs(MINUTE));

    expect(await redis.pttl(`user-sessions:${maria.id}`)).toBeGreaterThan(9 * MINUTE);

    await store.update(
      { ...short, lastActivityAt: Date.now() },
      short.refreshTokenId,
      inMs(20 * MINUTE),
    );

    expect(await redis.pttl(`user-sessions:${maria.id}`)).toBeGreaterThan(19 * MINUTE);
  });

  it('Должен перезаписывать сессию и переносить её срок, пока refresh-токен тот же', async () => {
    const session = createSession();
    await store.create(session, inMs(SHORT_TTL_MS));
    const touched = { ...session, lastActivityAt: session.lastActivityAt + 1 };

    await expect(store.update(touched, session.refreshTokenId, inMs(MINUTE))).resolves.toBe(true);
    await wait(SHORT_TTL_MS * 2);

    await expect(store.findById(session.id)).resolves.toEqual(touched);
    await expect(
      store.update({ ...touched, lastActivityAt: 0 }, 'other-refresh-token-id', inMs(MINUTE)),
    ).resolves.toBe(false);
    await expect(store.findById(session.id)).resolves.toEqual(touched);
  });

  it('Должен не воскрешать удалённую сессию', async () => {
    const session = createSession();
    await store.create(session, inMs(MINUTE));
    await store.delete(session.id);

    await expect(store.update(session, session.refreshTokenId, inMs(MINUTE))).resolves.toBe(false);
    await expect(store.findById(session.id)).resolves.toBeNull();
  });

  it('Должен пропускать из двух параллельных ротаций одного токена только одну', async () => {
    const session = createSession();
    await store.create(session, inMs(MINUTE));
    const rotations = [randomUUID(), randomUUID()].map((refreshTokenId) => ({
      ...session,
      refreshTokenId,
      previousRefreshTokenId: session.refreshTokenId,
    }));

    const results = await Promise.all(
      rotations.map((rotated) => store.update(rotated, session.refreshTokenId, inMs(MINUTE))),
    );

    expect(results.filter(Boolean)).toHaveLength(1);
    await expect(store.findById(session.id)).resolves.toEqual(rotations[results.indexOf(true)]);
  });

  it('Должен удалять все живые сессии пользователя и не трогать чужие', async () => {
    const laptop = createSession();
    const phone = createSession();
    const revokedEarlier = createSession();
    const foreign = createSession(admin);
    for (const session of [laptop, phone, revokedEarlier, foreign])
      await store.create(session, inMs(MINUTE));
    await store.delete(revokedEarlier.id);

    await expect(store.deleteByUserId(maria.id)).resolves.toBe(2);

    await expect(store.findById(laptop.id)).resolves.toBeNull();
    await expect(store.findById(phone.id)).resolves.toBeNull();
    await expect(store.findById(foreign.id)).resolves.toEqual(foreign);
    await expect(store.findByUserId(maria.id)).resolves.toEqual([]);
    await expect(store.deleteByUserId(maria.id)).resolves.toBe(0);
  });

  it('Должен считать отсутствующей запись в чужом формате и не перезаписывать её', async () => {
    const outdated = createSession();
    const garbage = createSession();
    await redis.set(`session:${outdated.id}`, JSON.stringify({ id: outdated.id }));
    await redis.set(`session:${garbage.id}`, 'не JSON');

    await expect(store.findById(outdated.id)).resolves.toBeNull();
    await expect(store.findById(garbage.id)).resolves.toBeNull();
    await expect(store.update(outdated, outdated.refreshTokenId, inMs(MINUTE))).resolves.toBe(
      false,
    );
    await expect(store.update(garbage, garbage.refreshTokenId, inMs(MINUTE))).resolves.toBe(false);
  });

  it('Должен отвечать 503, если Redis недоступен', { timeout: 15_000 }, async () => {
    // порт, на котором никто не слушает
    const offline = new RedisConnection(createConfigStub({ REDIS_URL: 'redis://127.0.0.1:1' }));

    try {
      await expect(new RedisSessionStoreAdapter(offline).findById('any')).rejects.toMatchObject({
        message: 'Сервис временно недоступен',
        status: 503,
      });
    } finally {
      offline.onModuleDestroy();
    }
  });
});
