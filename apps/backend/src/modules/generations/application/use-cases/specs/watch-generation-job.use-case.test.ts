import { HttpStatus, type HttpException } from '@nestjs/common';
import { firstValueFrom, toArray } from 'rxjs';
import type { GenerationJobEventType } from 'types/generations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { IGenerationJobsStorePort } from '~/modules/generations/application/ports/generation-jobs-store.port';
import { GetGenerationJobsUseCase } from '~/modules/generations/application/use-cases/get-generation-jobs.use-case';
import { StopGenerationUseCase } from '~/modules/generations/application/use-cases/stop-generation.use-case';
import { WatchGenerationJobUseCase } from '~/modules/generations/application/use-cases/watch-generation-job.use-case';
import type {
  GenerationPlanItemType,
  NewGenerationJobType,
} from '~/modules/generations/domain/types/generation-job.type';
import { SqliteGenerationJobsStoreAdapter } from '~/modules/generations/infrastructure/adapters/sqlite-generation-jobs-store.adapter';
import {
  ADMIN,
  createGenerationsKit,
  holdCloud,
  IVAN,
  MARIA,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const JOB_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';

const planItem = (name: string): GenerationPlanItemType => ({
  label: name,
  prompt: null,
  sources: [{ kind: 'input', field: 'baseImage' }],
  resultName: name,
});

const newJob = (overrides: Partial<NewGenerationJobType> = {}): NewGenerationJobType => ({
  id: JOB_ID,
  name: 'maria_19.11.2026_1763551234',
  workflow: 'gpt-covers',
  ownerId: MARIA.id,
  ownerLogin: MARIA.login,
  input: { setId: SET_IDS.photos, width: 3000 },
  resultsSet: { id: SET_IDS.photos, name: 'Осень' },
  items: [planItem('a.png'), planItem('b.png')],
  createdAt: new Date('2026-10-29T10:00:00.000Z'),
  ...overrides,
});

const START = {
  items: [planItem('a.png'), planItem('b.png')],
  resultsFolder: 'run',
  startedAt: new Date(),
};

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException,
  );

describe('Ход генерации и доступ к ней', () => {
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

  it('Должен отдавать снимок, затем изменения, и закрывать поток, когда генерация закончилась', async () => {
    await store.create(newJob());
    await store.start(JOB_ID, START);
    const events$ = await new WatchGenerationJobUseCase(store).execute(JOB_ID, MARIA);
    const collected = firstValueFrom(events$.pipe(toArray()));

    await store.update(JOB_ID, { items: { indexes: [0], status: 'done' } });
    await store.update(JOB_ID, { status: 'completed', finishedAt: new Date() });

    const events: GenerationJobEventType[] = await collected;
    expect(events.map(({ type }) => type)).toEqual(['snapshot', 'update', 'update']);
    expect(events[0]).toMatchObject({ job: { status: 'running', counts: { pending: 2 } } });
    expect(events[1]).toMatchObject({
      job: { counts: { done: 1, pending: 1 } },
      items: [{ index: 0, item: { label: 'a.png', status: 'done', error: null } }],
    });
    expect(events[2]).toMatchObject({ job: { status: 'completed' }, items: [] });
  });

  it('Должен сообщать ждущей генерации, что очередь сдвинулась, и что она началась', async () => {
    const ivanJob = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c12';
    await store.create(newJob({ id: ivanJob, ownerId: IVAN.id, ownerLogin: IVAN.login }));
    await store.create(newJob({ createdAt: new Date('2026-10-29T10:01:00.000Z') }));
    const events$ = await new WatchGenerationJobUseCase(store).execute(JOB_ID, MARIA);
    const events: GenerationJobEventType[] = [];
    const done = new Promise<void>((resolve) =>
      events$.subscribe({ next: (event) => events.push(event), complete: resolve }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    await store.start(ivanJob, START);
    await store.start(JOB_ID, START);
    await store.update(JOB_ID, { status: 'completed', finishedAt: new Date() });
    await done;

    expect(events.map(({ job }) => [job.status, job.queuePosition])).toEqual([
      ['queued', 2],
      ['queued', 1],
      ['running', null],
      ['completed', null],
    ]);
  });

  it('Должен отбрасывать изменения, которые уже вошли в снимок', async () => {
    await store.create(newJob());
    await store.start(JOB_ID, START);
    // снимок читается позже, чем пришло изменение, — как у внешнего хранилища
    let delaySnapshot = false;
    const slowStore: IGenerationJobsStorePort = {
      create: (...args) => store.create(...args),
      findPage: (...args) => store.findPage(...args),
      findActiveByOwner: (...args) => store.findActiveByOwner(...args),
      findByStatus: (...args) => store.findByStatus(...args),
      start: (...args) => store.start(...args),
      closeQueued: (...args) => store.closeQueued(...args),
      update: (...args) => store.update(...args),
      setItemResult: (...args) => store.setItemResult(...args),
      markResultDeleted: (...args) => store.markResultDeleted(...args),
      delete: (...args) => store.delete(...args),
      subscribe: (...args) => store.subscribe(...args),
      findById: async (id) => {
        if (delaySnapshot) await new Promise((resolve) => setTimeout(resolve, 5));

        return store.findById(id);
      },
    };
    const events$ = await new WatchGenerationJobUseCase(slowStore).execute(JOB_ID, MARIA);
    delaySnapshot = true;
    const collected = firstValueFrom(events$.pipe(toArray()));

    await store.update(JOB_ID, { items: { indexes: [0], status: 'running' } });
    await new Promise((resolve) => setTimeout(resolve, 10));
    await store.update(JOB_ID, { items: { indexes: [0], status: 'done' } });
    await store.update(JOB_ID, { status: 'completed', finishedAt: new Date() });

    const events: GenerationJobEventType[] = await collected;
    expect(events.map(({ type }) => type)).toEqual(['snapshot', 'update', 'update']);
    expect(events[0]).toMatchObject({
      job: { items: [{ status: 'running' }, { status: 'pending' }] },
    });
    expect(events[1]).toMatchObject({
      job: { counts: { done: 1, pending: 1 } },
      items: [{ index: 0, item: { label: 'a.png', status: 'done', error: null } }],
    });
    expect(events[2]).toMatchObject({ job: { status: 'completed' }, items: [] });
  });

  it('Должен закрывать поток законченной генерации сразу после снимка', async () => {
    await store.create(newJob());
    await store.closeQueued(JOB_ID, { status: 'stopped', error: null, finishedAt: new Date() });

    const events = await firstValueFrom(
      (await new WatchGenerationJobUseCase(store).execute(JOB_ID, MARIA)).pipe(toArray()),
    );

    expect(events).toHaveLength(1);
  });

  it('Должен показывать чужую генерацию всем, а управлять ею — только автору и администратору', async () => {
    await store.create(newJob({ ownerId: IVAN.id, ownerLogin: IVAN.login }));
    await store.closeQueued(JOB_ID, { status: 'stopped', error: null, finishedAt: new Date() });
    const snapshotFor = async (user: typeof MARIA) =>
      firstValueFrom(await new WatchGenerationJobUseCase(store).execute(JOB_ID, user));

    await expect(snapshotFor(MARIA)).resolves.toMatchObject({
      job: { ownerLogin: 'ivan', canManage: false },
    });
    await expect(snapshotFor(IVAN)).resolves.toMatchObject({ job: { canManage: true } });
    await expect(snapshotFor(ADMIN)).resolves.toMatchObject({ job: { canManage: true } });

    const jobs = new GetGenerationJobsUseCase(store);
    const page = { page: 1, pageSize: 20 };
    await expect(jobs.execute(page, MARIA)).resolves.toMatchObject({
      items: [{ ownerLogin: 'ivan', canManage: false }],
      total: 1,
    });
    await expect(jobs.execute({ ...page, mine: true }, MARIA)).resolves.toMatchObject({
      items: [],
      total: 0,
    });
  });

  it('Должен отвечать 404 на генерацию, которой нет', async () => {
    const error = await catchError(new WatchGenerationJobUseCase(store).execute(JOB_ID, MARIA));

    expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(error.message).toBe('Генерация не найдена');
  });
});

describe('StopGenerationUseCase', () => {
  it('Должен останавливать идущую генерацию и спокойно принимать повторную остановку', async () => {
    const kit = await createGenerationsKit();
    kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
    holdCloud(kit);
    const started = await kit.startGeneration.execute(MARIA, 'nbp-covers', {
      setId: SET_IDS.photos,
      prompt: 'Обложка',
      baseImage: uploadedPng(),
    });
    await expect.poll(async () => (await kit.store.findById(started.id))!.status).toBe('running');
    const stop = new StopGenerationUseCase(kit.store, kit.runner);

    // чужую генерацию видно, но остановить её нельзя
    const error = await catchError(stop.execute(started.id, IVAN));
    expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);

    await expect(stop.execute(started.id, MARIA)).resolves.toMatchObject({ status: 'stopping' });
    // администратор может остановить любую; повтор ничего не ломает
    await expect(stop.execute(started.id, ADMIN)).resolves.toMatchObject({
      status: 'stopping',
      items: [{ label: 'a.png' }],
    });
  });
});
