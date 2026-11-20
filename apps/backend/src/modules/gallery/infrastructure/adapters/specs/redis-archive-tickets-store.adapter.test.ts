import { Redis } from 'ioredis';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';
import { RedisArchiveTicketsStoreAdapter } from '~/modules/gallery/infrastructure/adapters/redis-archive-tickets-store.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import { flushTestRedis, getTestRedisUrl } from '~/shared/test-utils/test-redis';

const TEST_REDIS_URL = getTestRedisUrl(11);
const redisReachable = await flushTestRedis(TEST_REDIS_URL);

const MINUTE = 60_000;
const SHORT_TTL_MS = 100;
const GRANT = {
  scope: 'run' as const,
  setId: 'set-id',
  runId: 'run-id',
  login: 'maria',
  fileIds: ['file-id'],
};

const inMs = (ms: number) => new Date(Date.now() + ms);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Настоящий Redis (docker compose up -d); без него тест пропускается. */
describe.skipIf(!redisReachable)('RedisArchiveTicketsStoreAdapter', () => {
  const connection = new RedisConnection(createConfigStub({ REDIS_URL: TEST_REDIS_URL }));
  const store = new RedisArchiveTicketsStoreAdapter(connection);
  const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true });

  beforeEach(async () => {
    await flushTestRedis(TEST_REDIS_URL);
  });

  afterAll(async () => {
    connection.onModuleDestroy();
    redis.disconnect();
    await flushTestRedis(TEST_REDIS_URL);
  });

  it('Должен отдавать пропуск один раз', async () => {
    await store.save('ticket-1', GRANT, inMs(MINUTE));

    await expect(store.consume('unknown')).resolves.toBeNull();
    await expect(store.consume('ticket-1')).resolves.toEqual(GRANT);
    await expect(store.consume('ticket-1')).resolves.toBeNull();
  });

  it('Должен забывать пропуск в срок', async () => {
    await store.save('ticket-1', GRANT, inMs(SHORT_TTL_MS));

    await wait(SHORT_TTL_MS * 2);

    await expect(store.consume('ticket-1')).resolves.toBeNull();
  });

  it('Должен отдавать пропуск только одному из параллельных скачиваний', async () => {
    await store.save('ticket-1', GRANT, inMs(MINUTE));

    const results = await Promise.all([store.consume('ticket-1'), store.consume('ticket-1')]);

    expect(results.filter(Boolean)).toEqual([GRANT]);
  });

  it('Должен хранить не сам пропуск, а его хэш', async () => {
    await store.save('secret-ticket', GRANT, inMs(MINUTE));

    const keys = await redis.keys('*');

    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^ai-photo-studio:archive-ticket:[0-9a-f]{64}$/);
    expect(keys[0]).not.toContain('secret-ticket');
  });
});
