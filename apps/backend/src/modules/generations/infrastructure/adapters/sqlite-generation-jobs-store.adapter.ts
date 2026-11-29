import type { StatementSync } from 'node:sqlite';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { GENERATION_WORKFLOWS } from 'constants/generations';
import type {
  GenerationErrorType,
  GenerationItemStatusType,
  GenerationJobStatusType,
  GenerationSourceType,
} from 'types/generations';
import { generationItemStatusSchema, generationJobStatusSchema } from 'types/generations/schemas';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  GenerationJobCloseType,
  GenerationJobCreateResultType,
  IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { countItemStatuses } from '~/modules/generations/domain/rules/generation-job.rule';
import {
  describeInput,
  parseStoredInput,
  rerunOf,
  resultsRunOf,
} from '~/modules/generations/domain/rules/stored-input.rule';
import type {
  GenerationItemRecordType,
  GenerationJobChangeType,
  GenerationJobPatchType,
  GenerationJobRecordType,
  GenerationJobsFilterType,
  GenerationJobsPageRecordType,
  GenerationJobStartType,
  GenerationJobSummaryRecordType,
  GenerationPlanItemType,
  NewGenerationJobType,
} from '~/modules/generations/domain/types/generation-job.type';

type ListenerType = (change: GenerationJobChangeType) => void;

const jobRowSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  workflow: z.enum(GENERATION_WORKFLOWS),
  owner_id: z.string(),
  owner_login: z.string(),
  status: generationJobStatusSchema,
  input: z.string(),
  results_set_id: z.string(),
  results_set_name: z.string(),
  results_folder: z.string().nullable(),
  error: z.string().nullable(),
  created_at: z.number(),
  started_at: z.number().nullable(),
  finished_at: z.number().nullable(),
  version: z.number(),
});

const itemRowSchema = z.object({
  idx: z.number(),
  label: z.string(),
  status: generationItemStatusSchema,
  error: z.string().nullable(),
  prompt: z.string().nullable(),
  sources: z.string(),
  result_name: z.string().nullable(),
  result_file_id: z.string().nullable(),
  result_deleted: z.number(),
});

const statusCountRowSchema = z.object({
  status: generationItemStatusSchema,
  total: z.number(),
});

const idRowSchema = z.object({ id: z.string() });
const itemRefRowSchema = z.object({ job_id: z.string(), idx: z.number() });
const totalRowSchema = z.object({ total: z.number() });

type JobRowType = z.infer<typeof jobRowSchema>;

const toDate = (epochMs: number | null) => (epochMs === null ? null : new Date(epochMs));
// JSON-поля пишет только этот адаптер — их форма известна
const parseError = (json: string | null) =>
  json === null ? null : (JSON.parse(json) as GenerationErrorType);
const stringifyError = (error: GenerationErrorType | null | undefined) =>
  error ? JSON.stringify(error) : null;

const toItem = (row: unknown): GenerationItemRecordType & { index: number } => {
  const item = itemRowSchema.parse(row);

  return {
    index: item.idx,
    label: item.label,
    status: item.status,
    error: parseError(item.error),
    prompt: item.prompt,
    sources: JSON.parse(item.sources) as GenerationSourceType[],
    resultName: item.result_name,
    resultFileId: item.result_file_id,
    resultDeleted: item.result_deleted === 1,
  };
};

const ACTIVE_STATUSES_SQL = "('queued', 'running', 'stopping')";

// каждый фильтр отключается, если параметр NULL
const WHERE_FILTERS = `
  WHERE (:workflow IS NULL OR workflow = :workflow)
    AND (:excludeWorkflow IS NULL OR workflow <> :excludeWorkflow)
    AND (:status IS NULL OR status = :status)
    AND (:ownerId IS NULL OR owner_id = :ownerId)
`;

/**
 * Генерации в SQLite — история целиком: переживают рестарт вместе с очередью в Redis
 * и хранятся, пока их не удалят. Задачи — отдельными строками: статус одной меняется,
 * не переписывая остальные. Подписчики — в памяти процесса: очередь и SSE обслуживает один бэкенд.
 */
@Injectable()
export class SqliteGenerationJobsStoreAdapter implements IGenerationJobsStorePort, OnModuleDestroy {
  private readonly logger = new Logger('Generations');
  private readonly listeners = new Map<string, Set<ListenerType>>();

  private readonly insertJobStatement: StatementSync;
  private readonly insertItemStatement: StatementSync;
  private readonly selectActiveByOwnerStatement: StatementSync;
  private readonly selectJobStatement: StatementSync;
  private readonly selectPageStatement: StatementSync;
  private readonly countPageStatement: StatementSync;
  private readonly selectByStatusStatement: StatementSync;
  private readonly selectQueueStatement: StatementSync;
  private readonly selectItemsStatement: StatementSync;
  private readonly selectItemStatement: StatementSync;
  private readonly countItemsStatement: StatementSync;
  private readonly startStatement: StatementSync;
  private readonly closeQueuedStatement: StatementSync;
  private readonly updateJobStatement: StatementSync;
  private readonly updateItemStatement: StatementSync;
  private readonly setItemResultStatement: StatementSync;
  private readonly selectItemByResultStatement: StatementSync;
  private readonly markResultDeletedStatement: StatementSync;
  private readonly bumpJobStatement: StatementSync;
  private readonly skipAllItemsStatement: StatementSync;
  private readonly deleteItemsStatement: StatementSync;
  private readonly deleteJobStatement: StatementSync;
  private readonly bumpQueuedStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.insertJobStatement = database.prepare(`
      INSERT INTO generation_jobs
        (id, name, workflow, owner_id, owner_login, status, input, results_set_id, results_set_name, created_at)
      VALUES
        (:id, :name, :workflow, :ownerId, :ownerLogin, 'queued', :input, :resultsSetId, :resultsSetName, :createdAt)
    `);
    this.insertItemStatement = database.prepare(`
      INSERT INTO generation_job_items (job_id, idx, label, status, prompt, sources, result_name)
      VALUES (:jobId, :idx, :label, 'pending', :prompt, :sources, :resultName)
    `);
    this.selectActiveByOwnerStatement = database.prepare(`
      SELECT * FROM generation_jobs
      WHERE owner_id = :ownerId AND status IN ${ACTIVE_STATUSES_SQL}
      ORDER BY created_at, rowid
    `);
    this.selectJobStatement = database.prepare('SELECT * FROM generation_jobs WHERE id = :id');
    this.selectPageStatement = database.prepare(`
      SELECT * FROM generation_jobs
      ${WHERE_FILTERS}
      ORDER BY created_at DESC, rowid DESC
      LIMIT :limit OFFSET :offset
    `);
    this.countPageStatement = database.prepare(
      `SELECT count(*) AS total FROM generation_jobs ${WHERE_FILTERS}`,
    );
    this.selectByStatusStatement = database.prepare(
      'SELECT * FROM generation_jobs WHERE status = :status ORDER BY created_at, rowid',
    );
    // очередь — по времени постановки, как и в Redis
    this.selectQueueStatement = database.prepare(
      "SELECT id FROM generation_jobs WHERE status = 'queued' ORDER BY created_at, rowid",
    );
    this.selectItemsStatement = database.prepare(
      'SELECT * FROM generation_job_items WHERE job_id = :jobId ORDER BY idx',
    );
    this.selectItemStatement = database.prepare(
      'SELECT * FROM generation_job_items WHERE job_id = :jobId AND idx = :idx',
    );
    this.countItemsStatement = database.prepare(`
      SELECT status, count(*) AS total FROM generation_job_items
      WHERE job_id = :jobId GROUP BY status
    `);
    this.startStatement = database.prepare(`
      UPDATE generation_jobs
      SET status = 'running', started_at = :startedAt, results_folder = :resultsFolder, version = version + 1
      WHERE id = :id AND status = 'queued'
    `);
    this.closeQueuedStatement = database.prepare(`
      UPDATE generation_jobs
      SET status = :status, error = :error, finished_at = :finishedAt, version = version + 1
      WHERE id = :id AND status = 'queued'
    `);
    this.updateJobStatement = database.prepare(`
      UPDATE generation_jobs
      SET status = coalesce(:status, status),
          error = CASE WHEN :setError = 1 THEN :error ELSE error END,
          finished_at = coalesce(:finishedAt, finished_at),
          version = version + 1
      WHERE id = :id
    `);
    this.updateItemStatement = database.prepare(`
      UPDATE generation_job_items SET status = :status, error = :error WHERE job_id = :jobId AND idx = :idx
    `);
    this.setItemResultStatement = database.prepare(`
      UPDATE generation_job_items SET result_file_id = :resultFileId WHERE job_id = :jobId AND idx = :idx
    `);
    // файл папки генерации мог сохранить не она сама, а перезапуск её задачи — ищем во всех
    this.selectItemByResultStatement = database.prepare(
      'SELECT job_id, idx FROM generation_job_items WHERE result_file_id = :resultFileId',
    );
    this.markResultDeletedStatement = database.prepare(`
      UPDATE generation_job_items SET result_file_id = NULL, result_deleted = 1
      WHERE job_id = :jobId AND idx = :idx
    `);
    this.bumpJobStatement = database.prepare(
      'UPDATE generation_jobs SET version = version + 1 WHERE id = :id',
    );
    this.skipAllItemsStatement = database.prepare(
      "UPDATE generation_job_items SET status = 'skipped', error = NULL WHERE job_id = :jobId",
    );
    this.deleteItemsStatement = database.prepare(
      'DELETE FROM generation_job_items WHERE job_id = :jobId',
    );
    this.deleteJobStatement = database.prepare('DELETE FROM generation_jobs WHERE id = :id');
    this.bumpQueuedStatement = database.prepare(
      "UPDATE generation_jobs SET version = version + 1 WHERE status = 'queued'",
    );
  }

  async create(job: NewGenerationJobType): Promise<GenerationJobCreateResultType> {
    return this.database.transaction((): GenerationJobCreateResultType => {
      if (this.selectActiveByOwnerStatement.get({ ownerId: job.ownerId })) return 'owner-busy';

      this.insertJobStatement.run({
        id: job.id,
        name: job.name,
        workflow: job.workflow,
        ownerId: job.ownerId,
        ownerLogin: job.ownerLogin,
        input: JSON.stringify(job.input),
        resultsSetId: job.resultsSet.id,
        resultsSetName: job.resultsSet.name,
        createdAt: job.createdAt.getTime(),
      });
      this.insertItems(job.id, job.items);

      return 'created';
    });
  }

  async findById(id: string): Promise<GenerationJobRecordType | null> {
    const row = this.selectJobStatement.get({ id });
    if (row === undefined) return null;

    const job = jobRowSchema.parse(row);
    const items = this.selectItemsStatement.all({ jobId: id }).map(toItem);

    return {
      ...this.toSummary(job, this.queuePositions()),
      input: parseStoredInput(job.input),
      items: items.map(({ index: _index, ...item }) => item),
    };
  }

  async findPage({
    page,
    pageSize,
    workflow,
    excludeWorkflow,
    status,
    ownerId,
  }: GenerationJobsFilterType): Promise<GenerationJobsPageRecordType> {
    const filters = {
      workflow: workflow ?? null,
      excludeWorkflow: excludeWorkflow ?? null,
      status: status ?? null,
      ownerId: ownerId ?? null,
    };
    const rows = this.selectPageStatement.all({
      ...filters,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    return {
      items: this.toSummaries(rows),
      total: totalRowSchema.parse(this.countPageStatement.get(filters)).total,
    };
  }

  async findActiveByOwner(ownerId: string): Promise<GenerationJobSummaryRecordType[]> {
    return this.toSummaries(this.selectActiveByOwnerStatement.all({ ownerId }));
  }

  async findByStatus(
    statuses: readonly GenerationJobStatusType[],
  ): Promise<GenerationJobSummaryRecordType[]> {
    return this.toSummaries(
      statuses.flatMap((status) => this.selectByStatusStatement.all({ status })),
    );
  }

  async start(
    id: string,
    { items, resultsFolder, startedAt }: GenerationJobStartType,
  ): Promise<GenerationJobSummaryRecordType | null> {
    const started = this.database.transaction(() => {
      const changes = this.startStatement.run({
        id,
        resultsFolder,
        startedAt: startedAt.getTime(),
      }).changes;
      if (Number(changes) === 0) return false;

      // состав набора мог измениться, пока генерация ждала очереди
      this.deleteItemsStatement.run({ jobId: id });
      this.insertItems(id, items);

      return true;
    });
    if (!started) return null;

    const job = this.readSummary(id);
    this.notify(job, this.selectItemsStatement.all({ jobId: id }).map(toItem));
    this.notifyQueue();

    return job;
  }

  async closeQueued(
    id: string,
    { status, error, finishedAt }: GenerationJobCloseType,
  ): Promise<GenerationJobSummaryRecordType | null> {
    const closed = this.database.transaction(() => {
      const changes = this.closeQueuedStatement.run({
        id,
        status,
        error: stringifyError(error),
        finishedAt: finishedAt.getTime(),
      }).changes;
      if (Number(changes) === 0) return false;

      this.skipAllItemsStatement.run({ jobId: id });

      return true;
    });
    if (!closed) return null;

    const job = this.readSummary(id);
    this.notify(job, this.selectItemsStatement.all({ jobId: id }).map(toItem));
    this.notifyQueue();

    return job;
  }

  async update(
    id: string,
    patch: GenerationJobPatchType,
  ): Promise<GenerationJobSummaryRecordType | null> {
    const indexes = patch.items?.indexes ?? [];

    const updated = this.database.transaction(() => {
      const changes = this.updateJobStatement.run({
        id,
        status: patch.status ?? null,
        setError: patch.error === undefined ? 0 : 1,
        error: stringifyError(patch.error),
        finishedAt: patch.finishedAt?.getTime() ?? null,
      }).changes;
      if (Number(changes) === 0) return false;

      for (const idx of indexes)
        this.updateItemStatement.run({
          jobId: id,
          idx,
          status: patch.items!.status,
          error: stringifyError(patch.items!.error),
        });

      return true;
    });
    if (!updated) return null;

    const job = this.readSummary(id);
    this.notify(
      job,
      indexes.flatMap((idx) => {
        const row = this.selectItemStatement.get({ jobId: id, idx });

        return row === undefined ? [] : [toItem(row)];
      }),
    );

    return job;
  }

  async setItemResult(id: string, index: number, resultFileId: string): Promise<void> {
    this.setItemResultStatement.run({ jobId: id, idx: index, resultFileId });
  }

  async markResultDeleted(resultFileId: string): Promise<boolean> {
    const marked = this.database.transaction(() => {
      const row = this.selectItemByResultStatement.get({ resultFileId });
      if (row === undefined) return null;

      const { job_id: jobId, idx } = itemRefRowSchema.parse(row);
      this.markResultDeletedStatement.run({ jobId, idx });
      // новая версия — чтобы подписчики, открывшие поток раньше, не отбросили изменение
      this.bumpJobStatement.run({ id: jobId });

      return { jobId, idx };
    });
    if (marked === null) return false;

    const row = this.selectItemStatement.get(marked);
    this.notify(this.readSummary(marked.jobId), row === undefined ? [] : [toItem(row)]);

    return true;
  }

  async delete(id: string): Promise<boolean> {
    return Number(this.deleteJobStatement.run({ id }).changes) > 0;
  }

  subscribe(id: string, listener: ListenerType): () => void {
    const listeners = this.listeners.get(id) ?? new Set();
    listeners.add(listener);
    this.listeners.set(id, listeners);

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.listeners.delete(id);
    };
  }

  onModuleDestroy(): void {
    this.listeners.clear();
  }

  private insertItems(jobId: string, items: readonly GenerationPlanItemType[]): void {
    items.forEach(({ label, prompt, sources, resultName }, idx) =>
      this.insertItemStatement.run({
        jobId,
        idx,
        label,
        prompt,
        sources: JSON.stringify(sources),
        resultName,
      }),
    );
  }

  private queuePositions(): Map<string, number> {
    return new Map(
      this.selectQueueStatement.all().map((row, index) => [idRowSchema.parse(row).id, index + 1]),
    );
  }

  /** По статусам из SQL, без чтения самих задач: у генерации их может быть тысячи. */
  private countsOf(jobId: string): Map<GenerationItemStatusType, number> {
    return new Map(
      this.countItemsStatement
        .all({ jobId })
        .map((row) => statusCountRowSchema.parse(row))
        .map(({ status, total }) => [status, total]),
    );
  }

  private toSummary(
    job: JobRowType,
    positions: Map<string, number>,
  ): GenerationJobSummaryRecordType {
    const input = parseStoredInput(job.input);

    return {
      id: job.id,
      name: job.name,
      workflow: job.workflow,
      ownerId: job.owner_id,
      ownerLogin: job.owner_login,
      status: job.status,
      queuePosition: positions.get(job.id) ?? null,
      resultsSet: { id: job.results_set_id, name: job.results_set_name },
      resultsFolder: job.results_folder,
      resultsRunId: resultsRunOf(job.id, input),
      rerunOf: rerunOf(input),
      createdAt: new Date(job.created_at),
      startedAt: toDate(job.started_at),
      finishedAt: toDate(job.finished_at),
      error: parseError(job.error),
      counts: countItemStatuses(this.countsOf(job.id)),
      ...describeInput(input),
      version: job.version,
    };
  }

  private toSummaries(rows: unknown[]): GenerationJobSummaryRecordType[] {
    const positions = this.queuePositions();

    return rows.map((row) => this.toSummary(jobRowSchema.parse(row), positions));
  }

  private readSummary(id: string): GenerationJobSummaryRecordType {
    return this.toSummary(
      jobRowSchema.parse(this.selectJobStatement.get({ id })),
      this.queuePositions(),
    );
  }

  /** Очередь сдвинулась: у всех, кто ждёт, сменился номер. */
  private notifyQueue(): void {
    this.bumpQueuedStatement.run();

    for (const job of this.toSummaries(this.selectByStatusStatement.all({ status: 'queued' })))
      this.notify(job, []);
  }

  private notify(
    job: GenerationJobSummaryRecordType,
    items: (GenerationItemRecordType & { index: number })[],
  ): void {
    const listeners = this.listeners.get(job.id);
    if (!listeners) return;

    const changedItems = items.map(({ index, ...item }) => ({ index, item }));

    for (const listener of listeners) {
      try {
        listener({ job, changedItems });
      } catch (error) {
        // сломанный подписчик не должен останавливать генерацию
        this.logger.error(`Подписчик генерации ${job.id} упал`, error);
      }
    }
  }
}
