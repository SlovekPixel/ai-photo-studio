import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { runMigrations } from '~/core/database/infrastructure/migrations';

/** Версия схемы до появления owner_id у папок результатов. */
const BEFORE_RUN_OWNER_ID = 5;
/** Версия схемы до переименования наборов: папка набора всегда была upload/<название>. */
const BEFORE_SET_RENAME = 7;
/** Версия схемы до дерева галереи: наборы — плоским списком. */
const BEFORE_GALLERY_TREE = 8;

describe('Миграции', () => {
  it('Должен заполнять автора у папок результатов, созданных до появления owner_id', () => {
    const db = new DatabaseSync(':memory:');
    runMigrations(db, BEFORE_RUN_OWNER_ID);
    db.exec(`
      INSERT INTO photo_sets (id, name, name_key, owner_id, owner_login, storage_prefix, created_at)
      VALUES ('set-1', 'Осень', 'осень', 'ivan-id', 'ivan', 'upload/Осень', 0);
      INSERT INTO generation_jobs
        (id, workflow, owner_id, owner_login, status, input, results_set_id, results_set_name, created_at)
      VALUES ('run-1', 'gpt-covers', 'maria-id', 'maria', 'completed', '{}', 'set-1', 'Осень', 0);
      INSERT INTO result_runs (id, set_id, folder, storage_prefix, workflow, owner_login, created_at)
      VALUES
        ('run-1', 'set-1', 'a', 'upload/Осень/results/a', 'gpt-covers', 'maria', 0),
        ('run-orphan', 'set-1', 'b', 'upload/Осень/results/b', 'gpt-covers', 'olga', 0);
    `);

    runMigrations(db, BEFORE_GALLERY_TREE);

    expect(db.prepare('SELECT id, owner_id FROM result_runs ORDER BY id').all()).toEqual([
      { id: 'run-1', owner_id: 'maria-id' },
      // генерации нет — удалить такую папку сможет только администратор
      { id: 'run-orphan', owner_id: '' },
    ]);
  });

  it('Должен заводить ключ папки у наборов, созданных до переименования, и не давать двум наборам одну папку', () => {
    const db = new DatabaseSync(':memory:');
    runMigrations(db, BEFORE_SET_RENAME);
    db.exec(`
      INSERT INTO photo_sets (id, name, name_key, owner_id, owner_login, storage_prefix, created_at)
      VALUES
        ('set-1', 'Осень', 'осень', 'ivan-id', 'ivan', 'upload/Осень', 0),
        ('set-2', 'Summer', 'summer', 'ivan-id', 'ivan', 'upload/Summer', 0);
    `);

    runMigrations(db, BEFORE_GALLERY_TREE);

    expect(db.prepare('SELECT id, storage_prefix_key FROM photo_sets ORDER BY id').all()).toEqual([
      { id: 'set-1', storage_prefix_key: 'upload/осень' },
      { id: 'set-2', storage_prefix_key: 'upload/summer' },
    ]);
    expect(() =>
      db.exec(`
        INSERT INTO photo_sets
          (id, name, name_key, owner_id, owner_login, storage_prefix, storage_prefix_key, created_at)
        VALUES ('set-3', 'Зима', 'зима', 'ivan-id', 'ivan', 'upload/ОСЕНЬ', 'upload/осень', 0);
      `),
    ).toThrow(/UNIQUE/);
  });

  it('Должен удалять тестовые наборы старой галереи вместе с фото и результатами и заводить подкатегории', () => {
    const db = new DatabaseSync(':memory:');
    runMigrations(db, BEFORE_GALLERY_TREE);
    db.exec(`
      INSERT INTO photo_sets
        (id, name, name_key, owner_id, owner_login, storage_prefix, storage_prefix_key, created_at)
      VALUES ('set-1', 'Осень', 'осень', 'ivan-id', 'ivan', 'upload/Осень', 'upload/осень', 0);
      INSERT INTO photos (id, set_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES ('photo-1', 'set-1', 'a.png', 'a.png', 'upload/Осень/a.png', 'image/png', 1, 0);
      INSERT INTO result_runs (id, set_id, folder, storage_prefix, workflow, owner_login, created_at)
      VALUES ('run-1', 'set-1', 'a', 'upload/Осень/results/a', 'gpt-covers', 'ivan', 0);
      INSERT INTO result_files (id, run_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES ('file-1', 'run-1', 'a.png', 'a.png', 'upload/Осень/results/a/a.png', 'image/png', 1, 0);
    `);

    runMigrations(db);

    for (const table of ['photo_sets', 'photos', 'result_runs', 'result_files'])
      expect(db.prepare(`SELECT count(*) AS total FROM ${table}`).get()).toEqual({ total: 0 });
    expect(db.prepare('SELECT name FROM gallery_categories ORDER BY name_key').all()).toEqual([
      { name: 'Водолазки' },
      { name: 'Джинсы' },
      { name: 'Поло' },
    ]);
  });
});
