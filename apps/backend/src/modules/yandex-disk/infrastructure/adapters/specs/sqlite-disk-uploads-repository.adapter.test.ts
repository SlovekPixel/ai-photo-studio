import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  DiskUploadRecordType,
  NewDiskUploadType,
} from '~/modules/yandex-disk/domain/types/disk-upload.type';
import { SqliteDiskUploadsRepositoryAdapter } from '~/modules/yandex-disk/infrastructure/adapters/sqlite-disk-uploads-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const NOW = new Date('2026-11-19T10:00:00.000Z');
const HOUR = 60 * 60 * 1000;

const UPLOAD: NewDiskUploadType = {
  ownerId: 'maria-id',
  ownerLogin: 'maria',
  setId: 'set-id',
  runId: 'run-id',
  fileIds: ['a-id', 'b-id'],
  folder: 'Обложки',
  total: 2,
};

describe('SqliteDiskUploadsRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let uploads: SqliteDiskUploadsRepositoryAdapter;

  /** Новая выгрузка; у пользователя идущая одна — каждому тесту свои пользователи, где их нужно несколько. */
  const create = async (overrides: Partial<NewDiskUploadType> = {}) => {
    const created = await uploads.create({ ...UPLOAD, ...overrides });
    if (created === 'owner-busy') throw new Error('У пользователя уже есть идущая выгрузка');

    return created;
  };

  const finish = (upload: DiskUploadRecordType, finishedAt = NOW) =>
    uploads.finish(upload.id, { status: 'done', error: null, finishedAt });

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    uploads = new SqliteDiskUploadsRepositoryAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
    vi.useRealTimers();
  });

  it('Должен заводить выгрузку в очереди и отдавать её целиком', async () => {
    const created = await create();

    expect(created).toEqual({
      bySource: false,
      ...UPLOAD,
      id: expect.any(String),
      status: 'queued',
      uploaded: 0,
      failed: 0,
      failures: [],
      error: null,
      createdAt: NOW,
      finishedAt: null,
    });
    await expect(uploads.findById(created.id)).resolves.toEqual(created);
    // все результаты генерации — без списка
    await expect(create({ ownerId: 'ivan-id', fileIds: null })).resolves.toMatchObject({
      fileIds: null,
    });
  });

  it('Должен не заводить вторую выгрузку, пока первая в очереди или в работе', async () => {
    const first = await create();

    await expect(uploads.hasActive('maria-id')).resolves.toBe(true);
    await expect(uploads.create(UPLOAD)).resolves.toBe('owner-busy');
    await uploads.start(first.id);
    await expect(uploads.create(UPLOAD)).resolves.toBe('owner-busy');
    // у другого пользователя — своя
    await expect(uploads.hasActive('ivan-id')).resolves.toBe(false);
    await expect(create({ ownerId: 'ivan-id' })).resolves.toMatchObject({ status: 'queued' });

    // закончилась — можно следующую
    await uploads.finish(first.id, {
      status: 'failed',
      error: { message: 'Яндекс Диск недоступен' },
      finishedAt: NOW,
    });
    await expect(uploads.hasActive('maria-id')).resolves.toBe(false);
    await expect(create()).resolves.toMatchObject({ status: 'queued' });
  });

  it('Должен начинать выгрузку один раз', async () => {
    const { id } = await create();

    await expect(uploads.start(id)).resolves.toBe(true);
    await expect(uploads.start(id)).resolves.toBe(false);
    expect((await uploads.findById(id))?.status).toBe('running');
  });

  it('Должен считать ход и запоминать не больше заданного числа причин', async () => {
    const { id } = await create({ total: 5 });

    await uploads.addProgress(id, { uploaded: 1 }, 2);
    await uploads.addProgress(id, { failed: 1, failure: { name: 'a.png', message: 'раз' } }, 2);
    await uploads.addProgress(id, { failed: 2, failure: { name: '', message: 'два' } }, 2);
    await uploads.addProgress(id, { failed: 1, failure: { name: 'c.png', message: 'три' } }, 2);

    expect(await uploads.findById(id)).toMatchObject({
      uploaded: 1,
      failed: 4,
      failures: [
        { name: 'a.png', message: 'раз' },
        { name: '', message: 'два' },
      ],
    });
  });

  it('Должен закрывать выгрузку с ошибкой и без', async () => {
    const done = await create();
    await finish(done);
    const failed = await create();
    await uploads.finish(failed.id, {
      status: 'failed',
      error: { message: 'На Яндекс Диске закончилось место', details: 'HTTP 507' },
      finishedAt: NOW,
    });

    expect(await uploads.findById(done.id)).toMatchObject({
      status: 'done',
      error: null,
      finishedAt: NOW,
    });
    expect(await uploads.findById(failed.id)).toMatchObject({
      status: 'failed',
      error: { message: 'На Яндекс Диске закончилось место', details: 'HTTP 507' },
    });
  });

  it('Должен отдавать свои выгрузки за период, новые первыми', async () => {
    const old = await create({ folder: 'Старая' });
    await finish(old);
    vi.setSystemTime(NOW.getTime() + 2 * HOUR);
    const first = await create({ folder: 'Первая' });
    await finish(first);
    const second = await create({ folder: 'Вторая' });
    await create({ ownerId: 'ivan-id', folder: 'Чужая' });

    const since = new Date(NOW.getTime() + HOUR);
    const found = await uploads.findByOwner('maria-id', since, 10);

    expect(found.map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(found.map(({ id }) => id)).not.toContain(old.id);
    await expect(uploads.findByOwner('maria-id', since, 1)).resolves.toHaveLength(1);
  });

  it('Должен находить выгрузки по состоянию в порядке постановки', async () => {
    const first = await create({ ownerId: 'maria-id' });
    const second = await create({ ownerId: 'ivan-id' });
    const running = await create({ ownerId: 'olga-id' });
    await uploads.start(running.id);

    expect((await uploads.findByStatus(['queued'])).map(({ id }) => id)).toEqual([
      first.id,
      second.id,
    ]);
    expect((await uploads.findByStatus(['running'])).map(({ id }) => id)).toEqual([running.id]);
    await expect(uploads.findByStatus([])).resolves.toEqual([]);
  });

  it('Должен удалять только давно закончившиеся выгрузки', async () => {
    const old = await create();
    await finish(old);
    const fresh = await create();
    await finish(fresh, new Date(NOW.getTime() + 2 * HOUR));
    const queued = await create();

    await expect(uploads.deleteFinishedBefore(new Date(NOW.getTime() + HOUR))).resolves.toBe(1);
    await expect(uploads.findById(old.id)).resolves.toBeNull();
    await expect(uploads.findById(fresh.id)).resolves.not.toBeNull();
    await expect(uploads.findById(queued.id)).resolves.not.toBeNull();
  });
});
