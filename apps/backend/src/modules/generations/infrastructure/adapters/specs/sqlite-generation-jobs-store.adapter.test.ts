import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  GenerationJobChangeType,
  GenerationPlanItemType,
  NewGenerationJobType,
} from '~/modules/generations/domain/types/generation-job.type';
import { SqliteGenerationJobsStoreAdapter } from '~/modules/generations/infrastructure/adapters/sqlite-generation-jobs-store.adapter';
import { IVAN, MARIA, SET_IDS } from '~/modules/generations/specs/generations-test-kit';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const PHOTO_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa';

let jobNumber = 0;

/** Задача апскейла: на входе фото набора, результат — под его именем. */
const planItem = (name: string): GenerationPlanItemType => ({
  label: name,
  prompt: null,
  sources: [{ kind: 'photo', setId: SET_IDS.photos, setName: 'Осень', photoId: PHOTO_ID, name }],
  resultName: name,
});

const newJob = (overrides: Partial<NewGenerationJobType> = {}): NewGenerationJobType => ({
  id: `0b9d6a3e-6f3c-4a59-9a8f-${String(++jobNumber).padStart(12, '0')}`,
  name: `maria_19.11.2026_${1763551234 + jobNumber}`,
  workflow: 'seedvr2-upscale',
  ownerId: MARIA.id,
  ownerLogin: MARIA.login,
  input: { setId: SET_IDS.photos, width: 3000 },
  resultsSet: { id: SET_IDS.photos, name: 'Осень' },
  items: [planItem('a.png'), planItem('b.png')],
  createdAt: new Date(Date.UTC(2026, 9, 29, 10, jobNumber)),
  ...overrides,
});

const START = {
  items: [planItem('a.png'), planItem('b.png'), planItem('c.png')],
  resultsFolder: 'run',
  startedAt: new Date(),
};

const STOPPED = { status: 'stopped', error: null, finishedAt: new Date() } as const;

describe('SqliteGenerationJobsStoreAdapter', () => {
  let database: SqliteDatabase;
  let store: SqliteGenerationJobsStoreAdapter;

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    store = new SqliteGenerationJobsStoreAdapter(database);
  });

  afterEach(() => {
    store.onModuleDestroy();
    database.onModuleDestroy();
  });

  it('Должен ставить генерацию в очередь с задачами и входом, а вторую того же владельца — нет', async () => {
    const job = newJob();

    await expect(store.create(job)).resolves.toBe('created');
    await expect(store.create(newJob())).resolves.toBe('owner-busy');
    await expect(store.findById(job.id)).resolves.toMatchObject({
      status: 'queued',
      queuePosition: 1,
      input: { setId: SET_IDS.photos, width: 3000 },
      resultsSet: { id: SET_IDS.photos, name: 'Осень' },
      resultsFolder: null,
      counts: { total: 2, pending: 2 },
      // общие настройки — для истории
      prompt: null,
      width: 3000,
      items: [
        {
          label: 'a.png',
          status: 'pending',
          error: null,
          prompt: null,
          sources: [{ kind: 'photo', photoId: PHOTO_ID, name: 'a.png', setName: 'Осень' }],
          resultName: 'a.png',
          resultFileId: null,
          resultDeleted: false,
        },
        { label: 'b.png', status: 'pending', resultName: 'b.png' },
      ],
    });
  });

  it('Должен считать место в очереди по времени постановки', async () => {
    const first = newJob({ ownerId: IVAN.id });
    const second = newJob();
    await store.create(first);
    await store.create(second);

    const { items } = await store.findPage({ page: 1, pageSize: 20 });
    expect(items.map(({ queuePosition }) => queuePosition)).toEqual([2, 1]);

    await store.start(first.id, START);
    expect(await store.findById(second.id)).toMatchObject({ queuePosition: 1 });
    expect(await store.findById(first.id)).toMatchObject({
      status: 'running',
      queuePosition: null,
    });
  });

  it('Должен брать генерацию в работу или снимать с очереди — что-то одно', async () => {
    const job = newJob();
    await store.create(job);

    const started = await store.start(job.id, START);
    expect(started).toMatchObject({
      status: 'running',
      resultsFolder: 'run',
      counts: { total: 3 },
    });
    await expect(store.closeQueued(job.id, STOPPED)).resolves.toBeNull();

    const other = newJob({ ownerId: IVAN.id });
    await store.create(other);
    await expect(store.closeQueued(other.id, STOPPED)).resolves.toMatchObject({
      status: 'stopped',
      counts: { skipped: 2 },
    });
    await expect(store.start(other.id, START)).resolves.toBeNull();
  });

  it('Должен менять статус задач и сообщать подписчику изменившиеся — с сохранённым результатом', async () => {
    const job = newJob();
    await store.create(job);
    await store.start(job.id, START);
    const changes: GenerationJobChangeType[] = [];
    const unsubscribe = store.subscribe(job.id, (change) => changes.push(change));

    await store.setItemResult(job.id, 0, 'result-a');
    await store.update(job.id, { items: { indexes: [0], status: 'done', error: null } });
    await store.update(job.id, {
      items: { indexes: [1, 2], status: 'failed', error: { message: 'OOM' } },
    });
    unsubscribe();
    await store.update(job.id, { status: 'completed', finishedAt: new Date() });

    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      changedItems: [{ index: 0, item: { status: 'done', resultFileId: 'result-a' } }],
    });
    expect(changes[1]).toMatchObject({
      job: { counts: { done: 1, failed: 2 } },
      changedItems: [
        { index: 1, item: { label: 'b.png', status: 'failed', error: { message: 'OOM' } } },
        { index: 2, item: { label: 'c.png', status: 'failed', error: { message: 'OOM' } } },
      ],
    });
    expect(await store.findById(job.id)).toMatchObject({
      status: 'completed',
      finishedAt: expect.any(Date),
    });
  });

  it('Должен отмечать удалённый результат: задача остаётся без файла, подписчик узнаёт сразу', async () => {
    const job = newJob();
    await store.create(job);
    await store.start(job.id, START);
    await store.setItemResult(job.id, 0, 'result-a');
    await store.setItemResult(job.id, 1, 'result-b');
    await store.update(job.id, { items: { indexes: [0, 1], status: 'done', error: null } });
    const { version } = (await store.findById(job.id))!;
    const changes: GenerationJobChangeType[] = [];
    const unsubscribe = store.subscribe(job.id, (change) => changes.push(change));

    await expect(store.markResultDeleted('result-a')).resolves.toBe(true);
    // такого результата ни у одной задачи нет — или он уже удалён
    await expect(store.markResultDeleted('result-a')).resolves.toBe(false);
    unsubscribe();

    expect(changes).toHaveLength(1);
    expect(changes[0]!.job.version).toBeGreaterThan(version);
    expect(changes[0]!.changedItems).toMatchObject([
      { index: 0, item: { status: 'done', resultFileId: null, resultDeleted: true } },
    ]);
    expect((await store.findById(job.id))!.items.slice(0, 2)).toMatchObject([
      { resultName: 'a.png', resultFileId: null, resultDeleted: true },
      { resultName: 'b.png', resultFileId: 'result-b', resultDeleted: false },
    ]);
  });

  it('Должен знать, что перезапуск задачи пишет в папку исходной генерации, и отмечать его удалённый результат', async () => {
    const source = newJob();
    await store.create(source);
    await store.start(source.id, START);
    await store.update(source.id, { status: 'completed', finishedAt: new Date() });
    const rerun = newJob({
      workflow: 'seedvr2-upscale',
      ownerId: IVAN.id,
      ownerLogin: IVAN.login,
      input: {
        rerun: { jobId: source.id, tasks: [{ itemIndex: 1, taskIndex: 1 }] },
        prompt: 'перекрась водолазку',
      },
      items: [planItem('b_2.png')],
    });
    await store.create(rerun);
    await store.start(rerun.id, { ...START, items: [planItem('b_2.png')] });
    await store.setItemResult(rerun.id, 0, 'result-rerun');

    await expect(store.findById(source.id)).resolves.toMatchObject({
      resultsRunId: source.id,
      rerunOf: null,
    });
    await expect(store.findById(rerun.id)).resolves.toMatchObject({
      resultsRunId: source.id,
      rerunOf: { jobId: source.id, itemIndexes: [1] },
      prompt: 'перекрась водолазку',
    });

    // файл перезапуска удалили из папки исходной генерации — отмечается задача перезапуска
    await expect(store.markResultDeleted('result-rerun')).resolves.toBe(true);
    expect((await store.findById(rerun.id))!.items[0]).toMatchObject({
      resultFileId: null,
      resultDeleted: true,
    });
  });

  it('Должен находить генерации по статусу и незакончившиеся у владельца', async () => {
    const job = newJob();
    await store.create(job);
    await store.start(job.id, START);

    await expect(store.findByStatus(['running', 'stopping'])).resolves.toMatchObject([
      { id: job.id },
    ]);
    await expect(store.findByStatus(['queued'])).resolves.toEqual([]);
    await expect(store.findActiveByOwner(MARIA.id)).resolves.toMatchObject([{ id: job.id }]);
    await expect(store.findActiveByOwner(IVAN.id)).resolves.toEqual([]);
  });

  it('Должен хранить всю историю и отдавать её страницами под фильтрами, новые первыми', async () => {
    const ids: string[] = [];
    for (let index = 0; index < 25; index++) {
      const job = newJob(index % 5 === 0 ? { workflow: 'gpt-covers', ownerId: IVAN.id } : {});
      ids.push(job.id);
      await store.create(job);
      await store.closeQueued(job.id, STOPPED);
    }

    const firstPage = await store.findPage({ page: 1, pageSize: 10 });
    expect(firstPage.total).toBe(25);
    expect(firstPage.items.map(({ id }) => id)).toEqual(ids.toReversed().slice(0, 10));
    await expect(store.findPage({ page: 3, pageSize: 10 })).resolves.toMatchObject({
      total: 25,
      items: { length: 5 },
    });

    await expect(
      store.findPage({ page: 1, pageSize: 10, ownerId: IVAN.id }),
    ).resolves.toMatchObject({ total: 5 });
    await expect(
      store.findPage({ page: 1, pageSize: 10, workflow: 'seedvr2-upscale', status: 'stopped' }),
    ).resolves.toMatchObject({ total: 20 });
    await expect(
      store.findPage({ page: 1, pageSize: 2, excludeWorkflow: 'seedvr2-upscale' }),
    ).resolves.toMatchObject({ total: 5, items: { length: 2 } });
    await expect(
      store.findPage({ page: 1, pageSize: 10, status: 'completed' }),
    ).resolves.toMatchObject({ total: 0, items: [] });
  });

  it('Должен удалять генерацию вместе с задачами', async () => {
    const job = newJob();
    await store.create(job);

    await expect(store.delete(job.id)).resolves.toBe(true);
    await expect(store.findById(job.id)).resolves.toBeNull();
    await expect(store.delete(job.id)).resolves.toBe(false);
    expect(database.prepare('SELECT count(*) AS total FROM generation_job_items').get()).toEqual({
      total: 0,
    });
  });
});
