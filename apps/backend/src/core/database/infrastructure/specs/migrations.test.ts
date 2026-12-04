import { DatabaseSync } from 'node:sqlite';
import {
  CREATIVE_FUNNEL_RESULTS_CATEGORY_ID,
  CREATIVE_FUNNEL_RESULTS_SET_ID,
  UPSCALE_UPLOAD_CATEGORY_ID,
} from 'constants/gallery';
import { describe, expect, it } from 'vitest';
import { runMigrations } from '~/core/database/infrastructure/migrations';

/** Версия схемы до появления owner_id у папок результатов. */
const BEFORE_RUN_OWNER_ID = 5;
/** Версия схемы до переименования наборов: папка набора всегда была upload/<название>. */
const BEFORE_SET_RENAME = 7;
/** Версия схемы до дерева галереи: наборы — плоским списком. */
const BEFORE_GALLERY_TREE = 8;
const BEFORE_HIDDEN_UPSCALE_UPLOADS = 17;

describe('Миграции', () => {
  it('Восстанавливает папку каждого старого результата из снимка его исходников', () => {
    const db = new DatabaseSync(':memory:');
    runMigrations(db, 19);
    db.exec(`
      INSERT INTO photo_sets
        (id, name, name_key, owner_id, owner_login, storage_prefix, storage_prefix_key, created_at, section, category_id)
      SELECT 's', 'Новое имя', 'новое имя', 'u', 'u', 's', 's', 0, 'product', id FROM gallery_categories WHERE name = 'Джинсы';
      INSERT INTO result_runs (id, set_id, folder, storage_prefix, workflow, owner_login, created_at)
      VALUES ('r', 's', 'run', 's/results/run', 'gpt-funnel-adaptive', 'u', 0);
      INSERT INTO generation_jobs (id, workflow, owner_id, owner_login, status, input, results_set_id, results_set_name, created_at)
      VALUES ('r','gpt-funnel-adaptive','u','u','completed','{}','s','Старое имя',0);
      INSERT INTO result_files (id, run_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES ('f','r','a.png','a.png','k','image/png',1,0), ('g','r','b.png','b.png','k2','image/png',1,0);
      INSERT INTO generation_job_items (job_id,idx,label,status,result_file_id,sources) VALUES
        ('r',0,'a','done','f','[{"kind":"photo","setName":"Поло / Обложки / Лето"},{"kind":"photo","setName":"Джинсы / PK-1"}]'),
        ('r',1,'b','done','g','[{"kind":"photo","setName":"Джинсы / Старое имя"},{"kind":"photo","setName":"Поло / PK-2"}]');
    `);
    runMigrations(db);
    expect(db.prepare('SELECT source_folder FROM result_files ORDER BY id').all()).toEqual([
      { source_folder: 'Исходный контент для WB/Поло/Обложки/Лето' },
      { source_folder: 'Исходные фото товара/Джинсы/Старое имя' },
    ]);
    expect(db.prepare('SELECT adaptive_source_folder FROM result_files ORDER BY id').all()).toEqual(
      [{ adaptive_source_folder: 'Джинсы/PK-1' }, { adaptive_source_folder: 'Поло/PK-2' }],
    );
    db.close();
  });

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

    expect(db.prepare('SELECT id FROM photo_sets').all()).toEqual([
      { id: CREATIVE_FUNNEL_RESULTS_SET_ID },
    ]);
    for (const table of ['photos', 'result_runs', 'result_files'])
      expect(db.prepare(`SELECT count(*) AS total FROM ${table}`).get()).toEqual({ total: 0 });
    expect(
      db
        .prepare('SELECT name FROM gallery_categories WHERE id NOT IN (?, ?) ORDER BY name_key')
        .all(UPSCALE_UPLOAD_CATEGORY_ID, CREATIVE_FUNNEL_RESULTS_CATEGORY_ID),
    ).toEqual([{ name: 'Водолазки' }, { name: 'Джинсы' }, { name: 'Поло' }]);
  });

  it('Должен скрывать старую папку апскейла и сохранять ссылки на исходники и результаты', () => {
    const db = new DatabaseSync(':memory:');
    runMigrations(db, BEFORE_HIDDEN_UPSCALE_UPLOADS);
    db.exec(`
      INSERT INTO gallery_categories (id, name, name_key, created_at)
      VALUES ('old-upscale', 'Апскейл', 'апскейл', 0);
      INSERT INTO photo_sets (
        id, name, name_key, section, category_id, wb_folder, owner_id, owner_login,
        storage_prefix, storage_prefix_key, created_at, is_upscale_upload
      ) VALUES (
        'upload', 'Фото', 'фото', 'product', 'old-upscale', '', 'owner', 'maria',
        'previous/Фото', 'previous/фото', 0, 1
      );
      INSERT INTO photos (id, set_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES ('photo', 'upload', 'a.png', 'a.png', 'previous/Фото/a.png', 'image/png', 1, 0);
      INSERT INTO result_runs (
        id, set_id, folder, storage_prefix, workflow, owner_id, owner_login, created_at
      ) VALUES (
        'run', 'upload', 'run', 'previous/Фото/results/run', 'seedvr2-upscale', 'owner', 'maria', 0
      );
    `);

    runMigrations(db);

    expect(
      db.prepare("SELECT id FROM gallery_categories WHERE id = 'old-upscale'").get(),
    ).toBeUndefined();
    expect(
      db.prepare("SELECT category_id, storage_prefix FROM photo_sets WHERE id = 'upload'").get(),
    ).toEqual({
      category_id: UPSCALE_UPLOAD_CATEGORY_ID,
      storage_prefix: 'previous/Фото',
    });
    expect(db.prepare('SELECT storage_key FROM photos').get()).toEqual({
      storage_key: 'previous/Фото/a.png',
    });
    expect(db.prepare('SELECT set_id, storage_prefix FROM result_runs').get()).toEqual({
      set_id: 'upload',
      storage_prefix: 'previous/Фото/results/run',
    });
    db.close();
  });
});
