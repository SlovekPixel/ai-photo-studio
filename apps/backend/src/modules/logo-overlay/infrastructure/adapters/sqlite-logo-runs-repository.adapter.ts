import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { IMAGE_MIME_TYPES } from 'constants/images';
import { logoRunKindSchema } from 'types/logo-overlay/schemas';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { SELECT_USED_BYTES } from '~/core/database/infrastructure/used-bytes.query';
import type {
  AddLogoFileResultType,
  ILogoRunsRepositoryPort,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { toLogoNameKey } from '~/modules/logo-overlay/domain/rules/logo-run.rule';
import type {
  LogoFileRecordType,
  LogoRunRecordType,
  NewLogoFileType,
  NewLogoRunType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';

const runRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  owner_id: z.string(),
  owner_login: z.string(),
  kind: logoRunKindSchema,
  storage_prefix: z.string(),
  created_at: z.number(),
  files_count: z.number(),
  total_bytes: z.number(),
});

const fileRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  name: z.string(),
  storage_key: z.string(),
  mime_type: z.enum(IMAGE_MIME_TYPES),
  size: z.number(),
  created_at: z.number(),
});

const countRowSchema = z.object({ total: z.number() });

const toRun = (row: unknown): LogoRunRecordType => {
  const run = runRowSchema.parse(row);

  return {
    id: run.id,
    name: run.name,
    ownerId: run.owner_id,
    ownerLogin: run.owner_login,
    kind: run.kind,
    storagePrefix: run.storage_prefix,
    createdAt: new Date(run.created_at),
    filesCount: run.files_count,
    totalBytes: run.total_bytes,
  };
};

const toFile = (row: unknown): LogoFileRecordType => {
  const file = fileRowSchema.parse(row);

  return {
    id: file.id,
    runId: file.run_id,
    name: file.name,
    storageKey: file.storage_key,
    mimeType: file.mime_type,
    size: file.size,
    createdAt: new Date(file.created_at),
  };
};

const SELECT_RUNS = `
  SELECT r.*,
    (SELECT count(*) FROM logo_files f WHERE f.run_id = r.id) AS files_count,
    (SELECT coalesce(sum(size), 0) FROM logo_files f WHERE f.run_id = r.id) AS total_bytes
  FROM logo_runs r
`;

/** Таблицы logo_runs и logo_files; имя фото уникально в запуске без учёта регистра (name_key). */
@Injectable()
export class SqliteLogoRunsRepositoryAdapter implements ILogoRunsRepositoryPort {
  private readonly insertRunStatement: StatementSync;
  private readonly selectRunStatement: StatementSync;
  private readonly selectAllStatement: StatementSync;
  private readonly selectByOwnerStatement: StatementSync;
  private readonly selectFilesStatement: StatementSync;
  private readonly selectNameStatement: StatementSync;
  private readonly countFilesStatement: StatementSync;
  private readonly usedBytesStatement: StatementSync;
  private readonly insertFileStatement: StatementSync;
  private readonly deleteFilesStatement: StatementSync;
  private readonly deleteRunStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.insertRunStatement = database.prepare(`
      INSERT INTO logo_runs (id, name, owner_id, owner_login, kind, storage_prefix, created_at)
      VALUES (:id, :name, :ownerId, :ownerLogin, :kind, :storagePrefix, :createdAt)
    `);
    this.selectRunStatement = database.prepare(`${SELECT_RUNS} WHERE r.id = :id`);
    this.selectAllStatement = database.prepare(
      `${SELECT_RUNS} ORDER BY r.created_at DESC, r.rowid DESC`,
    );
    this.selectByOwnerStatement = database.prepare(
      `${SELECT_RUNS} WHERE r.owner_id = :ownerId ORDER BY r.created_at DESC, r.rowid DESC`,
    );
    this.selectFilesStatement = database.prepare(
      'SELECT * FROM logo_files WHERE run_id = :runId ORDER BY name',
    );
    this.selectNameStatement = database.prepare(
      'SELECT id FROM logo_files WHERE run_id = :runId AND name_key = :nameKey',
    );
    this.countFilesStatement = database.prepare(
      'SELECT count(*) AS total FROM logo_files WHERE run_id = :runId',
    );
    this.usedBytesStatement = database.prepare(SELECT_USED_BYTES);
    this.insertFileStatement = database.prepare(`
      INSERT INTO logo_files (id, run_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES (:id, :runId, :name, :nameKey, :storageKey, :mimeType, :size, :createdAt)
      RETURNING *
    `);
    // список ID — одним JSON-параметром: их до 200, столько плейсхолдеров собирать незачем
    this.deleteFilesStatement = database.prepare(
      'DELETE FROM logo_files WHERE id IN (SELECT value FROM json_each(:ids))',
    );
    this.deleteRunStatement = database.prepare('DELETE FROM logo_runs WHERE id = :id');
  }

  async create(run: NewLogoRunType): Promise<LogoRunRecordType> {
    this.insertRunStatement.run({
      id: run.id,
      name: run.name,
      ownerId: run.ownerId,
      ownerLogin: run.ownerLogin,
      kind: run.kind ?? 'logo',
      storagePrefix: run.storagePrefix,
      createdAt: run.createdAt.getTime(),
    });

    return toRun(this.selectRunStatement.get({ id: run.id }));
  }

  async findById(runId: string): Promise<LogoRunRecordType | null> {
    const row = this.selectRunStatement.get({ id: runId });

    return row === undefined ? null : toRun(row);
  }

  async findAll(ownerId: string | null): Promise<LogoRunRecordType[]> {
    const rows =
      ownerId === null
        ? this.selectAllStatement.all()
        : this.selectByOwnerStatement.all({ ownerId });

    return rows.map(toRun);
  }

  async findFiles(runId: string): Promise<LogoFileRecordType[]> {
    return this.selectFilesStatement.all({ runId }).map(toFile);
  }

  async addFile(
    runId: string,
    file: NewLogoFileType,
    { maxFiles, maxTotalBytes }: { maxFiles: number; maxTotalBytes: number },
  ): Promise<AddLogoFileResultType> {
    return this.database.transaction((): AddLogoFileResultType => {
      if (this.selectRunStatement.get({ id: runId }) === undefined) return 'run-not-found';

      const nameKey = toLogoNameKey(file.name);
      if (this.selectNameStatement.get({ runId, nameKey })) return 'name-taken';
      if (countRowSchema.parse(this.countFilesStatement.get({ runId })).total >= maxFiles)
        return 'run-full';
      if (countRowSchema.parse(this.usedBytesStatement.get()).total + file.size > maxTotalBytes)
        return 'storage-full';

      return toFile(
        this.insertFileStatement.get({
          id: randomUUID(),
          runId,
          name: file.name,
          nameKey,
          storageKey: file.storageKey,
          mimeType: file.mimeType,
          size: file.size,
          createdAt: Date.now(),
        }),
      );
    });
  }

  async deleteFiles(fileIds: readonly string[]): Promise<void> {
    this.deleteFilesStatement.run({ ids: JSON.stringify(fileIds) });
  }

  async delete(runId: string): Promise<boolean> {
    return Number(this.deleteRunStatement.run({ id: runId }).changes) > 0;
  }
}
