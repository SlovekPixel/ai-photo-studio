import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';
import { RedisInviteStoreAdapter } from '~/modules/users/infrastructure/adapters/redis-invite-store.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import { flushTestRedis, getTestRedisUrl } from '~/shared/test-utils/test-redis';

const TEST_REDIS_URL = getTestRedisUrl(13);
const redisReachable = await flushTestRedis(TEST_REDIS_URL);

const MINUTE = 60_000;
const ONE = 1;
const MANY = 10;

const createInvite = (
  login: string,
  ttlMs = 5 * MINUTE,
  createdAt = Date.now(),
): InviteRecordType => ({
  login,
  description: `Описание ${login}`,
  createdAt: new Date(createdAt),
  expiresAt: new Date(createdAt + ttlMs),
});

/** Настоящий Redis (docker compose up -d); без него тест пропускается. */
describe.skipIf(!redisReachable)('RedisInviteStoreAdapter', () => {
  const connection = new RedisConnection(createConfigStub({ REDIS_URL: TEST_REDIS_URL }));
  const store = new RedisInviteStoreAdapter(connection);

  beforeEach(async () => {
    await flushTestRedis(TEST_REDIS_URL);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    connection.onModuleDestroy();
    await flushTestRedis(TEST_REDIS_URL);
  });

  it('Должен находить ссылку по токену и в списке действующих', async () => {
    const invite = createInvite('Maria');

    await expect(store.create(invite, 'token-maria', ONE)).resolves.toBe('created');

    await expect(store.findByToken('token-maria')).resolves.toEqual(invite);
    await expect(store.findByToken('unknown-token')).resolves.toBeNull();
    await expect(store.findAll()).resolves.toEqual([invite]);
  });

  it('Должен отдавать действующие ссылки старыми первыми', async () => {
    const late = createInvite('late');
    const early = createInvite('early', 5 * MINUTE, Date.now() - MINUTE);
    await store.create(late, 'token-late', MANY);
    await store.create(early, 'token-early', MANY);

    await expect(store.findAll()).resolves.toEqual([early, late]);
  });

  it('Должен не держать больше maxActive действующих ссылок', async () => {
    await store.create(createInvite('maria'), 'token-maria', ONE);

    await expect(store.create(createInvite('ivan'), 'token-ivan', ONE)).resolves.toBe(
      'limit-reached',
    );
    await expect(store.findByToken('token-ivan')).resolves.toBeNull();
    await expect(store.create(createInvite('ivan'), 'token-ivan', 2)).resolves.toBe('created');
  });

  it('Должен не выдавать вторую ссылку на тот же ник в любом регистре', async () => {
    await store.create(createInvite('ivan'), 'token-ivan-1', MANY);

    await expect(store.create(createInvite('IVAN'), 'token-ivan-2', MANY)).resolves.toBe(
      'login-taken',
    );
    await expect(store.findByToken('token-ivan-2')).resolves.toBeNull();
  });

  it('Должен отдавать ссылку при регистрации один раз и освобождать место', async () => {
    const invite = createInvite('olga');
    await store.create(invite, 'token-olga', ONE);

    await expect(store.consume('token-olga')).resolves.toEqual(invite);
    await expect(store.consume('token-olga')).resolves.toBeNull();
    await expect(store.findByToken('token-olga')).resolves.toBeNull();
    await expect(store.findAll()).resolves.toEqual([]);

    await expect(store.create(createInvite('petr'), 'token-petr', ONE)).resolves.toBe('created');
  });

  it('Должен отзывать ссылку по нику, а старый токен — не открывать новую ссылку на тот же ник', async () => {
    await store.create(createInvite('Petr'), 'token-petr-old', ONE);

    await expect(store.revoke('petr')).resolves.toBe(true);
    await expect(store.revoke('petr')).resolves.toBe(false);
    await expect(store.findByToken('token-petr-old')).resolves.toBeNull();

    await store.create(createInvite('petr'), 'token-petr-new', ONE);

    await expect(store.findByToken('token-petr-old')).resolves.toBeNull();
    await expect(store.consume('token-petr-old')).resolves.toBeNull();
    await expect(store.findByToken('token-petr-new')).resolves.toMatchObject({ login: 'petr' });
  });

  it('Должен перестать находить ссылку ровно по истечении срока и освободить место', async () => {
    // только часы: таймеры клиента Redis остаются настоящими
    vi.useFakeTimers({ toFake: ['Date'] });
    const invite = createInvite('maria', 5 * MINUTE);
    await store.create(invite, 'token-maria', ONE);

    vi.setSystemTime(invite.expiresAt.getTime() - 1);
    await expect(store.findByToken('token-maria')).resolves.not.toBeNull();

    vi.setSystemTime(invite.expiresAt);
    await expect(store.findByToken('token-maria')).resolves.toBeNull();
    await expect(store.consume('token-maria')).resolves.toBeNull();
    await expect(store.revoke('maria')).resolves.toBe(false);
    await expect(store.findAll()).resolves.toEqual([]);
    await expect(store.create(createInvite('maria'), 'token-maria-2', ONE)).resolves.toBe(
      'created',
    );
  });

  it('Должен отдавать ссылку только одной из параллельных регистраций', async () => {
    await store.create(createInvite('olga'), 'token-olga', ONE);

    const results = await Promise.all([store.consume('token-olga'), store.consume('token-olga')]);

    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('Должен не превышать лимит при параллельном создании ссылок', async () => {
    const results = await Promise.all([
      store.create(createInvite('maria'), 'token-maria', ONE),
      store.create(createInvite('ivan'), 'token-ivan', ONE),
    ]);

    expect(results.sort()).toEqual(['created', 'limit-reached']);
    await expect(store.findAll()).resolves.toHaveLength(1);
  });
});
