import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { DISK_UPLOAD_STATUSES, type DiskUploadStatusName } from 'constants/yandex-disk';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  CreateDiskUploadResultType,
  IDiskUploadsRepositoryPort,
} from '~/modules/yandex-disk/application/ports/disk-uploads-repository.port';
import type {
  DiskUploadFinishType,
  DiskUploadProgressType,
  DiskUploadRecordType,
  NewDiskUploadType,
} from '~/modules/yandex-disk/domain/types/disk-upload.type';

const failureSchema = z.object({ name: z.string(), message: z.string() });
const errorSchema = z.object({ message: z.string(), details: z.string().optional() });

/** JSON-столбец: битое значение — то же, что пустое. */
const jsonColumn = <T extends z.ZodType>(schema: T, fallback: z.infer<T>) =>
  z.string().transform((text): z.infer<T> => {
    try {
      const parsed = schema.safeParse(JSON.parse(text));

      return parsed.success ? parsed.data : fallback;
    } catch {
      return fallback;
    }
  });

const failuresColumn = jsonColumn(z.array(failureSchema), []);

const uploadRowSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  owner_login: z.string(),
  set_id: z.string().nullable(),
  run_id: z.string().nullable(),
  file_ids: jsonColumn(z.array(z.string()).nullable(), null).nullable(),
  folder: z.string(),
  by_source: z.number(),
  layout_date: z.string().nullable(),
  status: z.enum(DISK_UPLOAD_STATUSES),
  total: z.number(),
  uploaded: z.number(),
  failed: z.number(),
  failures: failuresColumn,
  error: jsonColumn(errorSchema.nullable(), null).nullable(),
  created_at: z.number(),
  finished_at: z.number().nullable(),
});

const toUpload = (row: unknown): DiskUploadRecordType => {
  const upload = uploadRowSchema.parse(row);

  return {
    id: upload.id,
    ownerId: upload.owner_id,
    ownerLogin: upload.owner_login,
    setId: upload.set_id,
    runId: upload.run_id,
    fileIds: upload.file_ids ?? null,
    folder: upload.folder,
    bySource: Boolean(upload.by_source),
    ...(upload.layout_date ? { layoutDate: upload.layout_date } : {}),
    status: upload.status,
    total: upload.total,
    uploaded: upload.uploaded,
    failed: upload.failed,
    failures: upload.failures,
    error: upload.error ?? null,
    createdAt: new Date(upload.created_at),
    finishedAt: upload.finished_at === null ? null : new Date(upload.finished_at),
  };
};

/**
 * Таблица disk_uploads; новая выгрузка и запись хода — транзакциями: «одна на пользователя» не обходится
 * одновременными запросами, счётчики и причины неудач меняются вместе.
 */
@Injectable()
export class SqliteDiskUploadsRepositoryAdapter implements IDiskUploadsRepositoryPort {
  private readonly insertStatement: StatementSync;
  private readonly selectByIdStatement: StatementSync;
  private readonly selectByOwnerStatement: StatementSync;
  private readonly selectActiveByOwnerStatement: StatementSync;
  private readonly startStatement: StatementSync;
  private readonly failureListStatement: StatementSync;
  private readonly progressStatement: StatementSync;
  private readonly finishStatement: StatementSync;
  private readonly deleteFinishedStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.insertStatement = database.prepare(`
      INSERT INTO disk_uploads
        (id, owner_id, owner_login, set_id, run_id, file_ids, folder, by_source, layout_date, status, total, created_at)
      VALUES
        (:id, :ownerId, :ownerLogin, :setId, :runId, :fileIds, :folder, :bySource, :layoutDate, 'queued', :total, :createdAt)
    `);
    this.selectByIdStatement = database.prepare('SELECT * FROM disk_uploads WHERE id = :id');
    this.selectByOwnerStatement = database.prepare(`
      SELECT * FROM disk_uploads
      WHERE owner_id = :ownerId AND created_at >= :since
      ORDER BY created_at DESC, rowid DESC
      LIMIT :limit
    `);
    this.selectActiveByOwnerStatement = database.prepare(`
      SELECT id FROM disk_uploads
      WHERE owner_id = :ownerId AND status IN ('queued', 'running')
      LIMIT 1
    `);
    this.startStatement = database.prepare(
      "UPDATE disk_uploads SET status = 'running' WHERE id = :id AND status = 'queued'",
    );
    this.failureListStatement = database.prepare(
      'SELECT failures FROM disk_uploads WHERE id = :id',
    );
    this.progressStatement = database.prepare(`
      UPDATE disk_uploads
      SET uploaded = uploaded + :uploaded, failed = failed + :failed, failures = :failures
      WHERE id = :id
    `);
    this.finishStatement = database.prepare(`
      UPDATE disk_uploads SET status = :status, error = :error, finished_at = :finishedAt
      WHERE id = :id
    `);
    this.deleteFinishedStatement = database.prepare(`
      DELETE FROM disk_uploads
      WHERE status IN ('done', 'failed') AND finished_at < :before
    `);
  }

  async create(upload: NewDiskUploadType): Promise<CreateDiskUploadResultType> {
    // проверка и запись — одной транзакцией: из двух одновременных запросов пройдёт один
    return this.database.transaction(() => {
      if (this.selectActiveByOwnerStatement.get({ ownerId: upload.ownerId })) return 'owner-busy';

      const id = randomUUID();
      this.insertStatement.run({
        id,
        ownerId: upload.ownerId,
        ownerLogin: upload.ownerLogin,
        setId: upload.setId,
        runId: upload.runId,
        fileIds: upload.fileIds && JSON.stringify(upload.fileIds),
        folder: upload.folder,
        bySource: upload.bySource ? 1 : 0,
        layoutDate: upload.layoutDate ?? null,
        total: upload.total,
        createdAt: Date.now(),
      });

      return toUpload(this.selectByIdStatement.get({ id }));
    });
  }

  async hasActive(ownerId: string): Promise<boolean> {
    return this.selectActiveByOwnerStatement.get({ ownerId }) !== undefined;
  }

  async findById(id: string): Promise<DiskUploadRecordType | null> {
    const row = this.selectByIdStatement.get({ id });

    return row === undefined ? null : toUpload(row);
  }

  async findByOwner(ownerId: string, since: Date, limit: number): Promise<DiskUploadRecordType[]> {
    return this.selectByOwnerStatement
      .all({ ownerId, since: since.getTime(), limit })
      .map(toUpload);
  }

  async findByStatus(statuses: readonly DiskUploadStatusName[]): Promise<DiskUploadRecordType[]> {
    if (statuses.length === 0) return [];

    // статусы — из списка констант, не от пользователя
    const list = statuses.map((status) => `'${status}'`).join(', ');

    return this.database
      .prepare(`SELECT * FROM disk_uploads WHERE status IN (${list}) ORDER BY created_at, rowid`)
      .all()
      .map(toUpload);
  }

  async start(id: string): Promise<boolean> {
    return Number(this.startStatement.run({ id }).changes) > 0;
  }

  async addProgress(
    id: string,
    progress: DiskUploadProgressType,
    maxFailures: number,
  ): Promise<void> {
    this.database.transaction(() => {
      const row = this.failureListStatement.get({ id });
      if (row === undefined) return;

      const failures = failuresColumn.parse(row.failures);
      const failed = 'failed' in progress ? progress.failed : 0;
      if ('failure' in progress && failures.length < maxFailures) failures.push(progress.failure);

      this.progressStatement.run({
        id,
        uploaded: 'uploaded' in progress ? progress.uploaded : 0,
        failed,
        failures: JSON.stringify(failures),
      });
    });
  }

  async finish(id: string, { status, error, finishedAt }: DiskUploadFinishType): Promise<void> {
    this.finishStatement.run({
      id,
      status,
      error: error && JSON.stringify(error),
      finishedAt: finishedAt.getTime(),
    });
  }

  async deleteFinishedBefore(before: Date): Promise<number> {
    return Number(this.deleteFinishedStatement.run({ before: before.getTime() }).changes);
  }
}
