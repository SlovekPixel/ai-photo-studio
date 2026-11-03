import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteAccountsRepositoryAdapter } from '~/core/accounts/infrastructure/adapters/sqlite-accounts-repository.adapter';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const maria = { login: 'Maria', description: 'Мария, ретушёр', passwordHash: 'hash-1' };
const ivan = { login: 'ivan', description: 'Иван, фотограф', passwordHash: 'hash-2' };

describe('SqliteAccountsRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let repository: SqliteAccountsRepositoryAdapter;

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    repository = new SqliteAccountsRepositoryAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен создавать запись с id, датой создания и без входов и блокировки', async () => {
    const before = Date.now();
    const account = await repository.create(maria);

    expect(account).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      ...maria,
      createdAt: expect.any(Date),
      lastLoginAt: null,
      disabledAt: null,
    });
    expect(account!.createdAt.getTime()).toBeGreaterThanOrEqual(before);
    await expect(repository.findById(account!.id)).resolves.toEqual(account);
  });

  it('Должен считать ник уникальным без учёта регистра', async () => {
    await repository.create(maria);

    await expect(repository.create({ ...ivan, login: 'MARIA' })).resolves.toBeNull();
    await expect(repository.findByLogin('mArIa')).resolves.toMatchObject({ login: 'Maria' });
    await expect(repository.count()).resolves.toBe(1);
  });

  it('Должен отдавать записи от старых к новым', async () => {
    await repository.create(maria);
    await repository.create(ivan);

    const logins = (await repository.findAll()).map(({ login }) => login);

    expect(logins).toEqual(['Maria', 'ivan']);
  });

  it('Должен блокировать, разблокировать и запоминать последний вход', async () => {
    const { id } = (await repository.create(maria))!;
    const disabledAt = new Date('2026-10-25T10:00:00.000Z');
    const lastLoginAt = new Date('2026-10-25T09:00:00.000Z');

    await expect(repository.setDisabledAt(id, disabledAt)).resolves.toMatchObject({ disabledAt });
    await expect(repository.setDisabledAt(id, null)).resolves.toMatchObject({ disabledAt: null });

    await repository.setLastLoginAt(id, lastLoginAt);
    await expect(repository.findById(id)).resolves.toMatchObject({ lastLoginAt });
  });

  it('Должен удалять запись и отвечать, была ли она', async () => {
    const { id } = (await repository.create(maria))!;

    await expect(repository.delete(id)).resolves.toBe(true);
    await expect(repository.delete(id)).resolves.toBe(false);
    await expect(repository.findById(id)).resolves.toBeNull();
    await expect(repository.setDisabledAt(id, new Date())).resolves.toBeNull();
  });
});
