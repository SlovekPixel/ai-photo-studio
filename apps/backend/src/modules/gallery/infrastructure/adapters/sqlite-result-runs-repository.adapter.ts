import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { GENERATION_WORKFLOWS } from 'constants/generations';
import { IMAGE_MIME_TYPES } from 'constants/images';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { SELECT_USED_BYTES } from '~/core/database/infrastructure/used-bytes.query';
import type {
  AddResultFileResultType,
  AddRunInputsResultType,
  CreateResultRunResultType,
  IResultRunsRepositoryPort,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import { toNameKey } from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type {
  NewResultFileType,
  NewResultRunType,
  NewRunInputType,
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

const runRowSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  set_id: z.string(),
  folder: z.string(),
  storage_prefix: z.string(),
  workflow: z.enum(GENERATION_WORKFLOWS),
  owner_id: z.string(),
  owner_login: z.string(),
  created_at: z.number(),
  files_count: z.number(),
  total_bytes: z.number(),
});

const fileRowSchema = z.object({
  source_folder: z.string().nullable(),
  adaptive_source_folder: z.string().nullable(),
  id: z.string(),
  run_id: z.string(),
  name: z.string(),
  storage_key: z.string(),
  mime_type: z.enum(IMAGE_MIME_TYPES),
  size: z.number(),
  created_at: z.number(),
});

const totalRowSchema = z.object({ total: z.number() });
const keyRowSchema = z.object({ storage_key: z.string() });

const toKeys = (rows: unknown[]) => rows.map((row) => keyRowSchema.parse(row).storage_key);

/**
 * name_key изображения формы: двоеточия нет ни в одном пути результата (toResultFileName его заменяет),
 * поэтому с результатами они не пересекутся, а ключ хранилища у каждого свой.
 */
const toInputNameKey = (storageKey: string) => `:${storageKey}`;

const toRun = (row: unknown): ResultRunRecordType => {
  const run = runRowSchema.parse(row);

  return {
    id: run.id,
    name: run.name,
    setId: run.set_id,
    folder: run.folder,
    storagePrefix: run.storage_prefix,
    workflow: run.workflow,
    ownerId: run.owner_id,
    ownerLogin: run.owner_login,
    createdAt: new Date(run.created_at),
    filesCount: run.files_count,
    totalBytes: run.total_bytes,
  };
};

const toFile = (row: unknown): ResultFileRecordType => {
  const file = fileRowSchema.parse(row);

  return {
    id: file.id,
    sourceFolder: file.source_folder ?? undefined,
    adaptiveSourceFolder: file.adaptive_source_folder ?? undefined,
    runId: file.run_id,
    name: file.name,
    storageKey: file.storage_key,
    mimeType: file.mime_type,
    size: file.size,
    createdAt: new Date(file.created_at),
  };
};

// число и объём — только результатов: изображения формы в галерее не показываются
const SELECT_RUNS_WITH_TOTALS = `
  SELECT r.*, count(f.id) AS files_count, coalesce(sum(f.size), 0) AS total_bytes
  FROM result_runs r
  LEFT JOIN result_files f ON f.run_id = r.id AND f.kind = 'result'
`;

/**
 * Таблицы result_runs и result_files. Опись уходит вместе с набором (ON DELETE CASCADE).
 * Файл папки — результат (kind = 'result') или изображение формы запуска (kind = 'input').
 */
@Injectable()
export class SqliteResultRunsRepositoryAdapter implements IResultRunsRepositoryPort {
  private readonly selectSetStatement: StatementSync;
  private readonly insertRunStatement: StatementSync;
  private readonly selectBySetStatement: StatementSync;
  private readonly selectByIdStatement: StatementSync;
  private readonly selectFilesStatement: StatementSync;
  private readonly selectFileStatement: StatementSync;
  private readonly selectFilesByIdsStatement: StatementSync;
  private readonly selectFileByNameStatement: StatementSync;
  private readonly selectInputKeysStatement: StatementSync;
  private readonly selectInputKeysBySetStatement: StatementSync;
  private readonly usedBytesStatement: StatementSync;
  private readonly insertFileStatement: StatementSync;
  private readonly deleteFileStatement: StatementSync;
  private readonly deleteEmptyRunStatement: StatementSync;
  private readonly deleteRunStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.selectSetStatement = database.prepare('SELECT id FROM photo_sets WHERE id = :id');
    this.insertRunStatement = database.prepare(`
      INSERT INTO result_runs
        (id, name, set_id, folder, storage_prefix, workflow, owner_id, owner_login, created_at)
      VALUES (:id, :name, :setId, :folder, :storagePrefix, :workflow, :ownerId, :ownerLogin, :createdAt)
      ON CONFLICT (set_id, folder) DO NOTHING
      RETURNING *, 0 AS files_count, 0 AS total_bytes
    `);
    // папка, где одни изображения формы (все задачи упали), галерее не нужна — её видно в истории генераций
    this.selectBySetStatement = database.prepare(
      `${SELECT_RUNS_WITH_TOTALS} WHERE r.set_id = :setId GROUP BY r.id HAVING files_count > 0
       ORDER BY r.created_at DESC, r.rowid DESC`,
    );
    this.selectByIdStatement = database.prepare(
      `${SELECT_RUNS_WITH_TOTALS} WHERE r.id = :id GROUP BY r.id`,
    );
    this.selectFilesStatement = database.prepare(
      "SELECT * FROM result_files WHERE run_id = :runId AND kind = 'result' ORDER BY name",
    );
    this.selectFileStatement = database.prepare(
      "SELECT * FROM result_files WHERE run_id = :runId AND id = :id AND kind = 'result'",
    );
    // список ID — одним JSON-параметром: их до 10 000, столько плейсхолдеров не собрать
    this.selectFilesByIdsStatement = database.prepare(`
      SELECT * FROM result_files
      WHERE kind = 'result' AND id IN (SELECT value FROM json_each(:ids))
      ORDER BY run_id, name
    `);
    this.selectFileByNameStatement = database.prepare(
      'SELECT id FROM result_files WHERE run_id = :runId AND name_key = :nameKey',
    );
    this.selectInputKeysStatement = database.prepare(
      "SELECT storage_key FROM result_files WHERE run_id = :runId AND kind = 'input'",
    );
    this.selectInputKeysBySetStatement = database.prepare(`
      SELECT f.storage_key FROM result_files f JOIN result_runs r ON r.id = f.run_id
      WHERE r.set_id = :setId AND f.kind = 'input'
    `);
    this.usedBytesStatement = database.prepare(SELECT_USED_BYTES);
    this.insertFileStatement = database.prepare(`
      INSERT INTO result_files (id, run_id, kind, name, name_key, storage_key, mime_type, size, created_at, source_folder, adaptive_source_folder)
      VALUES (:id, :runId, :kind, :name, :nameKey, :storageKey, :mimeType, :size, :createdAt, :sourceFolder, :adaptiveSourceFolder)
      RETURNING *
    `);
    this.deleteFileStatement = database.prepare('DELETE FROM result_files WHERE id = :id');
    this.deleteEmptyRunStatement = database.prepare(`
      DELETE FROM result_runs
      WHERE id = :id AND NOT EXISTS (SELECT 1 FROM result_files WHERE run_id = :id)
    `);
    this.deleteRunStatement = database.prepare('DELETE FROM result_runs WHERE id = :id');
  }

  async create(run: NewResultRunType): Promise<CreateResultRunResultType> {
    return this.database.transaction((): CreateResultRunResultType => {
      if (this.selectSetStatement.get({ id: run.setId }) === undefined) return 'set-not-found';

      const row = this.insertRunStatement.get({ ...run, createdAt: run.createdAt.getTime() });

      return row === undefined ? 'folder-taken' : toRun(row);
    });
  }

  async findBySet(setId: string): Promise<ResultRunRecordType[]> {
    return this.selectBySetStatement.all({ setId }).map(toRun);
  }

  async findById(runId: string): Promise<ResultRunRecordType | null> {
    const row = this.selectByIdStatement.get({ id: runId });

    return row === undefined ? null : toRun(row);
  }

  async findFiles(runId: string): Promise<ResultFileRecordType[]> {
    return this.selectFilesStatement.all({ runId }).map(toFile);
  }

  async findFile(runId: string, fileId: string): Promise<ResultFileRecordType | null> {
    const row = this.selectFileStatement.get({ runId, id: fileId });

    return row === undefined ? null : toFile(row);
  }

  async findFilesByIds(fileIds: readonly string[]): Promise<ResultFileRecordType[]> {
    return this.selectFilesByIdsStatement.all({ ids: JSON.stringify(fileIds) }).map(toFile);
  }

  async findInputKeys(runId: string): Promise<string[]> {
    return toKeys(this.selectInputKeysStatement.all({ runId }));
  }

  async findInputKeysBySet(setId: string): Promise<string[]> {
    return toKeys(this.selectInputKeysBySetStatement.all({ setId }));
  }

  async addFile(
    runId: string,
    file: NewResultFileType,
    maxTotalBytes: number,
  ): Promise<AddResultFileResultType> {
    return this.database.transaction((): AddResultFileResultType => {
      if (this.selectByIdStatement.get({ id: runId }) === undefined) return 'run-not-found';
      if (this.selectFileByNameStatement.get({ runId, nameKey: toNameKey(file.name) }))
        return 'name-taken';

      const usedBytes = totalRowSchema.parse(this.usedBytesStatement.get()).total;
      if (usedBytes + file.size > maxTotalBytes) return 'storage-full';

      return toFile(
        this.insertFileStatement.get({
          id: randomUUID(),
          runId,
          kind: 'result',
          sourceFolder: file.sourceFolder ?? null,
          adaptiveSourceFolder: file.adaptiveSourceFolder ?? null,
          name: file.name,
          nameKey: toNameKey(file.name),
          storageKey: file.storageKey,
          mimeType: file.mimeType,
          size: file.size,
          createdAt: Date.now(),
        }),
      );
    });
  }

  async addInputs(
    runId: string,
    inputs: readonly NewRunInputType[],
    maxTotalBytes: number,
  ): Promise<AddRunInputsResultType> {
    return this.database.transaction((): AddRunInputsResultType => {
      if (this.selectByIdStatement.get({ id: runId }) === undefined) return 'run-not-found';

      const usedBytes = totalRowSchema.parse(this.usedBytesStatement.get()).total;
      const addedBytes = inputs.reduce((total, { size }) => total + size, 0);
      if (usedBytes + addedBytes > maxTotalBytes) return 'storage-full';

      for (const input of inputs)
        this.insertFileStatement.run({
          id: randomUUID(),
          runId,
          kind: 'input',
          sourceFolder: null,
          adaptiveSourceFolder: null,
          name: input.name,
          nameKey: toInputNameKey(input.storageKey),
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          size: input.size,
          createdAt: Date.now(),
        });

      return 'added';
    });
  }

  async deleteFile(fileId: string): Promise<void> {
    this.deleteFileStatement.run({ id: fileId });
  }

  async deleteIfEmpty(runId: string): Promise<boolean> {
    return Number(this.deleteEmptyRunStatement.run({ id: runId }).changes) > 0;
  }

  async delete(runId: string): Promise<boolean> {
    return Number(this.deleteRunStatement.run({ id: runId }).changes) > 0;
  }
}
