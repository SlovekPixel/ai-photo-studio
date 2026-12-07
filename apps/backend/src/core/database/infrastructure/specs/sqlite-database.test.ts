import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LATEST_SCHEMA_VERSION } from '~/core/database/infrastructure/migrations';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

describe('SqliteDatabase', () => {
  let directory: string;
  let databasePath: string;

  const open = () => new SqliteDatabase(createConfigStub({ DATABASE_PATH: databasePath }));

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'ai-photo-studio-'));
    // вложенная папка ещё не существует — её должен создать сам SqliteDatabase
    databasePath = join(directory, 'nested', 'app.sqlite');
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('Должен создавать файл и применять миграции', () => {
    const database = open();

    expect(database.prepare('PRAGMA user_version').get()).toEqual({
      user_version: LATEST_SCHEMA_VERSION,
    });
    expect(
      database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all(),
    ).toEqual([
      { name: 'admin_credentials' },
      { name: 'disk_uploads' },
      { name: 'gallery_categories' },
      { name: 'generation_job_items' },
      { name: 'generation_jobs' },
      { name: 'integration_secrets' },
      { name: 'logo_files' },
      { name: 'logo_runs' },
      { name: 'logs' },
      { name: 'photo_sets' },
      { name: 'photos' },
      { name: 'result_files' },
      { name: 'result_runs' },
      { name: 's3_settings' },
      { name: 'sqlite_sequence' },
      { name: 'users' },
    ]);

    database.onModuleDestroy();
  });

  it('Должен переоткрывать существующую БД без повторных миграций и с сохранением данных', () => {
    const first = open();
    first.prepare("INSERT INTO logs (created_at, level, message) VALUES (1, 'log', 'hello')").run();
    first.onModuleDestroy();

    const second = open();

    expect(second.prepare('SELECT message FROM logs').all()).toEqual([{ message: 'hello' }]);
    expect(second.isOpen).toBe(true);

    second.onModuleDestroy();
    expect(second.isOpen).toBe(false);
  });
});
