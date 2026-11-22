import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  LogoFileRecordType,
  NewLogoRunType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';
import { SqliteLogoRunsRepositoryAdapter } from '~/modules/logo-overlay/infrastructure/adapters/sqlite-logo-runs-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const RUN_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
const OTHER_RUN_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c12';
const LIMITS = { maxFiles: 3, maxTotalBytes: 1000 };

describe('SqliteLogoRunsRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let runs: SqliteLogoRunsRepositoryAdapter;

  const newRun = (overrides: Partial<NewLogoRunType> = {}): NewLogoRunType => ({
    id: RUN_ID,
    name: 'maria_22.11.2026_1795000000',
    ownerId: 'maria-id',
    ownerLogin: 'maria',
    storagePrefix: `logo-overlays/${RUN_ID}`,
    createdAt: new Date('2026-11-22T10:00:00.000Z'),
    ...overrides,
  });

  const file = (name: string, size = 100) => ({
    name,
    size,
    mimeType: 'image/png' as const,
    storageKey: `logo-overlays/${RUN_ID}/${name}`,
  });

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    runs = new SqliteLogoRunsRepositoryAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен заводить запуск пустым и отдавать его с числом фото и объёмом', async () => {
    await expect(runs.create(newRun())).resolves.toMatchObject({
      id: RUN_ID,
      ownerLogin: 'maria',
      filesCount: 0,
      totalBytes: 0,
    });

    await runs.addFile(RUN_ID, file('a.png', 120), LIMITS);
    await runs.addFile(RUN_ID, file('b.jpg', 30), LIMITS);

    await expect(runs.findById(RUN_ID)).resolves.toMatchObject({ filesCount: 2, totalBytes: 150 });
    await expect(runs.findById(OTHER_RUN_ID)).resolves.toBeNull();
  });

  it('Должен отдавать пользователю его запуски, а без фильтра — всех, новые первыми', async () => {
    await runs.create(newRun());
    await runs.create(
      newRun({
        id: OTHER_RUN_ID,
        ownerId: 'admin',
        ownerLogin: 'admin',
        storagePrefix: `logo-overlays/${OTHER_RUN_ID}`,
        createdAt: new Date('2026-11-22T11:00:00.000Z'),
      }),
    );

    expect((await runs.findAll('maria-id')).map(({ id }) => id)).toEqual([RUN_ID]);
    expect((await runs.findAll(null)).map(({ id }) => id)).toEqual([OTHER_RUN_ID, RUN_ID]);
  });

  it('Должен не пускать повтор имени без учёта регистра, лишнее фото и запись в чужой запуск', async () => {
    await runs.create(newRun());

    const added = (await runs.addFile(RUN_ID, file('a.png'), LIMITS)) as LogoFileRecordType;
    expect(added).toMatchObject({ runId: RUN_ID, name: 'a.png', mimeType: 'image/png', size: 100 });
    await expect(runs.addFile(RUN_ID, file('A.PNG'), LIMITS)).resolves.toBe('name-taken');
    await expect(runs.addFile(OTHER_RUN_ID, file('a.png'), LIMITS)).resolves.toBe('run-not-found');

    await runs.addFile(RUN_ID, file('b.png'), LIMITS);
    await runs.addFile(RUN_ID, file('c.png'), LIMITS);
    await expect(runs.addFile(RUN_ID, file('d.png'), LIMITS)).resolves.toBe('run-full');
  });

  it('Должен считать место вместе с остальным хранилищем', async () => {
    await runs.create(newRun());
    await runs.addFile(RUN_ID, file('a.png', 900), LIMITS);

    await expect(runs.addFile(RUN_ID, file('b.png', 101), LIMITS)).resolves.toBe('storage-full');
    await expect(runs.addFile(RUN_ID, file('b.png', 100), LIMITS)).resolves.toMatchObject({
      name: 'b.png',
    });
  });

  it('Должен отдавать фото по имени и удалять выбранные', async () => {
    await runs.create(newRun());
    const b = (await runs.addFile(RUN_ID, file('b.png'), LIMITS)) as LogoFileRecordType;
    await runs.addFile(RUN_ID, file('a.png'), LIMITS);

    expect((await runs.findFiles(RUN_ID)).map(({ name }) => name)).toEqual(['a.png', 'b.png']);

    await runs.deleteFiles([b.id, 'нет такого']);

    expect((await runs.findFiles(RUN_ID)).map(({ name }) => name)).toEqual(['a.png']);
  });

  it('Должен удалять запуск вместе с описью его фото', async () => {
    await runs.create(newRun());
    await runs.addFile(RUN_ID, file('a.png'), LIMITS);

    await expect(runs.delete(RUN_ID)).resolves.toBe(true);
    await expect(runs.delete(RUN_ID)).resolves.toBe(false);
    await expect(runs.findFiles(RUN_ID)).resolves.toEqual([]);
  });
});
