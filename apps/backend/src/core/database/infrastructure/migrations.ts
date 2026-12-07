import type { DatabaseSync } from 'node:sqlite';
import {
  CREATIVE_FUNNEL_RESULTS_CATEGORY_ID,
  CREATIVE_FUNNEL_RESULTS_SET_ID,
  GALLERY_SECTION_TITLES,
  UPSCALE_UPLOAD_CATEGORY_ID,
  WB_FOLDER_TITLES,
} from 'constants/gallery';

/**
 * Миграции по порядку: номер версии = индекс + 1, текущая версия хранится в PRAGMA user_version.
 * Уже применённые не меняются — новые только дописываются в конец.
 */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  INTEGER NOT NULL,
    level       TEXT    NOT NULL,
    context     TEXT,
    message     TEXT    NOT NULL,
    method      TEXT,
    path        TEXT,
    status_code INTEGER,
    ip          TEXT,
    comment     TEXT,
    duration_ms INTEGER
  );
  CREATE INDEX idx_logs_created_at ON logs (created_at);
  CREATE INDEX idx_logs_ip ON logs (ip);
  `,
  // учётные записи пользователей; администратор живёт в env и сюда не попадает
  `
  CREATE TABLE users (
    id            TEXT    PRIMARY KEY,
    login         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    description   TEXT    NOT NULL,
    password_hash TEXT    NOT NULL,
    created_at    INTEGER NOT NULL,
    last_login_at INTEGER,
    disabled_at   INTEGER
  );
  `,
  // наборы фото галереи: файлы — в хранилище (core/storage), здесь — их опись и объёмы
  `
  CREATE TABLE photo_sets (
    id             TEXT    PRIMARY KEY,
    name           TEXT    NOT NULL,
    -- название в нижнем регистре: COLLATE NOCASE не знает кириллицы
    name_key       TEXT    NOT NULL UNIQUE,
    owner_id       TEXT    NOT NULL,
    owner_login    TEXT    NOT NULL,
    storage_prefix TEXT    NOT NULL,
    created_at     INTEGER NOT NULL
  );
  CREATE TABLE photos (
    id          TEXT    PRIMARY KEY,
    set_id      TEXT    NOT NULL REFERENCES photo_sets (id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    name_key    TEXT    NOT NULL,
    storage_key TEXT    NOT NULL,
    mime_type   TEXT    NOT NULL,
    size        INTEGER NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (set_id, name_key)
  );
  `,
  // Генерации: в очереди Redis (BullMQ) — только их ID, всё остальное — здесь, чтобы пережить рестарт.
  // Результаты ложатся в наборы галереи: upload/<набор>/results/<folder>/…
  `
  CREATE TABLE generation_jobs (
    id               TEXT    PRIMARY KEY,
    workflow         TEXT    NOT NULL,
    owner_id         TEXT    NOT NULL,
    owner_login      TEXT    NOT NULL,
    status           TEXT    NOT NULL,
    input            TEXT    NOT NULL,
    -- без внешнего ключа: набор могут удалить, а история генерации останется
    results_set_id   TEXT    NOT NULL,
    results_set_name TEXT    NOT NULL,
    results_folder   TEXT,
    error            TEXT,
    created_at       INTEGER NOT NULL,
    started_at       INTEGER,
    finished_at      INTEGER,
    version          INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_generation_jobs_status ON generation_jobs (status);
  CREATE INDEX idx_generation_jobs_owner ON generation_jobs (owner_id);
  CREATE TABLE generation_job_items (
    job_id TEXT    NOT NULL REFERENCES generation_jobs (id) ON DELETE CASCADE,
    idx    INTEGER NOT NULL,
    label  TEXT    NOT NULL,
    status TEXT    NOT NULL,
    error  TEXT,
    PRIMARY KEY (job_id, idx)
  );
  CREATE TABLE result_runs (
    id             TEXT    PRIMARY KEY,
    set_id         TEXT    NOT NULL REFERENCES photo_sets (id) ON DELETE CASCADE,
    folder         TEXT    NOT NULL,
    storage_prefix TEXT    NOT NULL,
    workflow       TEXT    NOT NULL,
    owner_login    TEXT    NOT NULL,
    created_at     INTEGER NOT NULL,
    UNIQUE (set_id, folder)
  );
  CREATE TABLE result_files (
    id          TEXT    PRIMARY KEY,
    run_id      TEXT    NOT NULL REFERENCES result_runs (id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    name_key    TEXT    NOT NULL,
    storage_key TEXT    NOT NULL,
    mime_type   TEXT    NOT NULL,
    size        INTEGER NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (run_id, name_key)
  );
  `,
  // история генераций: что ушло на вход каждой задачи и какой файл получился;
  // изображения формы запуска — файлами папки генерации (kind = 'input'), в общем лимите места
  `
  ALTER TABLE generation_job_items ADD COLUMN prompt TEXT;
  ALTER TABLE generation_job_items ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE generation_job_items ADD COLUMN result_name TEXT;
  ALTER TABLE generation_job_items ADD COLUMN result_file_id TEXT;
  ALTER TABLE result_files ADD COLUMN kind TEXT NOT NULL DEFAULT 'result'
    CHECK (kind IN ('result', 'input'));
  CREATE INDEX idx_generation_jobs_created ON generation_jobs (created_at);
  `,
  // кто запустил генерацию — по ID, а не по нику: ник удалённого пользователя может занять другой.
  // По нему галерея решает, показывать ли удаление генерации; у папки и генерации один ID
  `
  ALTER TABLE result_runs ADD COLUMN owner_id TEXT NOT NULL DEFAULT '';
  UPDATE result_runs
  SET owner_id = coalesce((SELECT owner_id FROM generation_jobs WHERE id = result_runs.id), '');
  `,
  // результат задачи удалили по одному: файла больше нет, а задача остаётся в истории
  `
  ALTER TABLE generation_job_items ADD COLUMN result_deleted INTEGER NOT NULL DEFAULT 0;
  `,
  // Набор можно переименовать: меняется название, а файлы остаются в прежней «папке» хранилища.
  // Папка у каждого набора своя — новый набор со старым названием не ляжет в чужую и не удалит её.
  // Ключ — в нижнем регистре, как name_key; до переименований папка всегда была upload/<название>
  `
  ALTER TABLE photo_sets ADD COLUMN storage_prefix_key TEXT NOT NULL DEFAULT '';
  UPDATE photo_sets SET storage_prefix_key = 'upload/' || name_key;
  CREATE UNIQUE INDEX idx_photo_sets_storage_prefix_key ON photo_sets (storage_prefix_key);
  `,
  // Галерея — дерево: раздел → подкатегория (общая для обоих разделов) → набор, у контента WB —
  // ещё папка «Воронки» или «Обложки». Наборы до этой версии тестовые: уходят вместе с фото
  // и результатами генераций (DROP удаляет строки каскадом); их файлы в бакете не трогаются.
  // Название набора уникально в своей папке; wb_folder у фото товара — '': NULL в UNIQUE не совпадают
  `
  CREATE TABLE gallery_categories (
    id         TEXT    PRIMARY KEY,
    name       TEXT    NOT NULL,
    name_key   TEXT    NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );
  INSERT INTO gallery_categories (id, name, name_key, created_at) VALUES
    ('5205f440-f1ce-4b6d-97af-f89c8217095d', 'Поло', 'поло', 0),
    ('1f3a2685-4c07-4c1f-919f-84c3e03ac2e6', 'Джинсы', 'джинсы', 0),
    ('693157d5-876c-4b48-873c-b943828813a1', 'Водолазки', 'водолазки', 0);
  DROP TABLE photo_sets;
  CREATE TABLE photo_sets (
    id                 TEXT    PRIMARY KEY,
    section            TEXT    NOT NULL CHECK (section IN ('product', 'wb')),
    category_id        TEXT    NOT NULL REFERENCES gallery_categories (id),
    wb_folder          TEXT    NOT NULL DEFAULT '' CHECK (wb_folder IN ('', 'funnels', 'covers')),
    name               TEXT    NOT NULL,
    name_key           TEXT    NOT NULL,
    owner_id           TEXT    NOT NULL,
    owner_login        TEXT    NOT NULL,
    storage_prefix     TEXT    NOT NULL,
    storage_prefix_key TEXT    NOT NULL UNIQUE,
    created_at         INTEGER NOT NULL,
    UNIQUE (section, category_id, wb_folder, name_key),
    CHECK ((section = 'wb') = (wb_folder <> ''))
  );
  CREATE INDEX idx_photo_sets_category ON photo_sets (category_id);
  `,
  // название генерации у её папки результатов: им подписана папка в галерее и назван архив.
  // У генераций название лежит во входе (input), у папок, заведённых раньше, его нет
  `
  ALTER TABLE result_runs ADD COLUMN name TEXT;
  `,
  // название генерации присваивает бэкенд — отдельным столбцом. Генерации, запущенные, когда его задавали
  // в форме, хранят его во входе: переносим
  `
  ALTER TABLE generation_jobs ADD COLUMN name TEXT;
  UPDATE generation_jobs SET name = json_extract(input, '$.name')
  WHERE json_type(input, '$.name') = 'text';
  `,
  // выгрузки результатов на Яндекс Диск: идут в фоне, ход виден на сайте и после перезагрузки страницы.
  // file_ids — JSON выбранных результатов, NULL — все; failures — JSON первых неудач с причинами
  `
  CREATE TABLE disk_uploads (
    id          TEXT    PRIMARY KEY,
    owner_id    TEXT    NOT NULL,
    owner_login TEXT    NOT NULL,
    set_id      TEXT    NOT NULL,
    run_id      TEXT    NOT NULL,
    file_ids    TEXT,
    folder      TEXT    NOT NULL,
    status      TEXT    NOT NULL CHECK (status IN ('queued', 'running', 'done', 'failed')),
    total       INTEGER NOT NULL,
    uploaded    INTEGER NOT NULL DEFAULT 0,
    failed      INTEGER NOT NULL DEFAULT 0,
    failures    TEXT    NOT NULL DEFAULT '[]',
    error       TEXT,
    created_at  INTEGER NOT NULL,
    finished_at INTEGER
  );
  CREATE INDEX idx_disk_uploads_owner ON disk_uploads (owner_id, created_at);
  CREATE INDEX idx_disk_uploads_status ON disk_uploads (status);
  `,
  // ключи внешних сервисов из «Настроек» — зашифрованными (core/secrets). value NULL — администратор ключ удалил:
  // строка остаётся, чтобы ключ из устаревшей переменной .env не перенёсся заново
  `
  CREATE TABLE integration_secrets (
    name       TEXT    PRIMARY KEY CHECK (name IN ('comfyui', 'yandex-disk')),
    value      TEXT,
    updated_at INTEGER NOT NULL,
    updated_by TEXT    NOT NULL
  );
  `,
  // выгрузка на Яндекс Диск — и выбранных результатов разных генераций: набор и генерация становятся
  // необязательными. NOT NULL в SQLite не снять — таблица пересобирается с теми же данными
  `
  CREATE TABLE disk_uploads_next (
    id          TEXT    PRIMARY KEY,
    owner_id    TEXT    NOT NULL,
    owner_login TEXT    NOT NULL,
    set_id      TEXT,
    run_id      TEXT,
    file_ids    TEXT,
    folder      TEXT    NOT NULL,
    status      TEXT    NOT NULL CHECK (status IN ('queued', 'running', 'done', 'failed')),
    total       INTEGER NOT NULL,
    uploaded    INTEGER NOT NULL DEFAULT 0,
    failed      INTEGER NOT NULL DEFAULT 0,
    failures    TEXT    NOT NULL DEFAULT '[]',
    error       TEXT,
    created_at  INTEGER NOT NULL,
    finished_at INTEGER,
    CHECK ((set_id IS NULL) = (run_id IS NULL)),
    CHECK (run_id IS NOT NULL OR file_ids IS NOT NULL)
  );
  INSERT INTO disk_uploads_next SELECT
    id, owner_id, owner_login, set_id, run_id, file_ids, folder, status, total, uploaded, failed,
    failures, error, created_at, finished_at
  FROM disk_uploads;
  DROP TABLE disk_uploads;
  ALTER TABLE disk_uploads_next RENAME TO disk_uploads;
  CREATE INDEX idx_disk_uploads_owner ON disk_uploads (owner_id, created_at);
  CREATE INDEX idx_disk_uploads_status ON disk_uploads (status);
  `,
  // «Добавление логотипа»: запуски («архивы») и фото с логотипом в бакете под logo-overlays/<запуск>/.
  // Исходники не хранятся вовсе; фото удаляются вместе с запуском. Место — в общем лимите (used-bytes.query)
  `
  CREATE TABLE logo_runs (
    id             TEXT    PRIMARY KEY,
    name           TEXT    NOT NULL,
    owner_id       TEXT    NOT NULL,
    owner_login    TEXT    NOT NULL,
    storage_prefix TEXT    NOT NULL,
    created_at     INTEGER NOT NULL
  );
  CREATE INDEX idx_logo_runs_owner ON logo_runs (owner_id, created_at);
  CREATE TABLE logo_files (
    id          TEXT    PRIMARY KEY,
    run_id      TEXT    NOT NULL REFERENCES logo_runs (id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    name_key    TEXT    NOT NULL,
    storage_key TEXT    NOT NULL,
    mime_type   TEXT    NOT NULL,
    size        INTEGER NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (run_id, name_key)
  );
  `,
  `
  ALTER TABLE logo_runs ADD COLUMN kind TEXT NOT NULL DEFAULT 'logo' CHECK (kind IN ('logo', 'svg'));
  `,
  `
  ALTER TABLE photo_sets ADD COLUMN is_upscale_upload INTEGER NOT NULL DEFAULT 0
    CHECK (is_upscale_upload IN (0, 1));
  `,
  `
  INSERT INTO gallery_categories (id, name, name_key, created_at)
    VALUES ('${UPSCALE_UPLOAD_CATEGORY_ID}', 'Апскейл', '.upscale-uploads', unixepoch() * 1000);

  UPDATE gallery_categories SET name_key = '.legacy-upscale-uploads'
    WHERE name_key = 'апскейл'
      AND EXISTS (SELECT 1 FROM photo_sets WHERE category_id = gallery_categories.id AND is_upscale_upload = 1)
      AND NOT EXISTS (SELECT 1 FROM photo_sets WHERE category_id = gallery_categories.id AND is_upscale_upload = 0);

  UPDATE photo_sets SET category_id = '${UPSCALE_UPLOAD_CATEGORY_ID}' WHERE is_upscale_upload = 1;
  DELETE FROM gallery_categories WHERE name_key = '.legacy-upscale-uploads';
  `,
  `
  INSERT INTO gallery_categories (id, name, name_key, created_at)
    VALUES ('${CREATIVE_FUNNEL_RESULTS_CATEGORY_ID}', 'Креативная воронка', '.creative-funnel', unixepoch() * 1000);

  INSERT INTO photo_sets (
    id, section, category_id, wb_folder, name, name_key, owner_id, owner_login,
    storage_prefix, storage_prefix_key, created_at
  ) VALUES (
    '${CREATIVE_FUNNEL_RESULTS_SET_ID}', 'product', '${CREATIVE_FUNNEL_RESULTS_CATEGORY_ID}', '',
    'Результаты', 'результаты', 'system', 'system', 'creative-funnel', 'creative-funnel', unixepoch() * 1000
  );
  `,
  // В истории задач сохранена подпись исходного набора на момент запуска.
  // В обложках фото набора идёт после референса, в адаптиве первым идёт фото набора 1.
  `
  ALTER TABLE result_files ADD COLUMN source_folder TEXT;
  ALTER TABLE disk_uploads ADD COLUMN by_source INTEGER NOT NULL DEFAULT 0 CHECK (by_source IN (0, 1));
  WITH origins AS (
    SELECT i.result_file_id AS id, coalesce(json_extract(i.sources, '$[0].setName'),
      json_extract(i.sources, '$[1].setName')) AS label
    FROM generation_job_items i WHERE i.result_file_id IS NOT NULL
  )
  UPDATE result_files AS f SET source_folder = CASE
    WHEN instr(o.label, ' / ') > 0 THEN
      CASE WHEN instr(substr(o.label, instr(o.label, ' / ') + 3), ' / ') > 0
        THEN '${GALLERY_SECTION_TITLES.wb}' ELSE '${GALLERY_SECTION_TITLES.product}' END
      || '/' || replace(o.label, ' / ', '/')
    ELSE
      CASE s.section WHEN 'wb' THEN '${GALLERY_SECTION_TITLES.wb}' ELSE '${GALLERY_SECTION_TITLES.product}' END
      || '/' || c.name || '/' ||
      CASE s.wb_folder WHEN 'covers' THEN '${WB_FOLDER_TITLES.covers}/' WHEN 'funnels' THEN '${WB_FOLDER_TITLES.funnels}/' ELSE '' END || s.name
    END
  FROM result_files old JOIN result_runs r ON r.id = old.run_id
    JOIN photo_sets s ON s.id = r.set_id JOIN gallery_categories c ON c.id = s.category_id
    LEFT JOIN origins o ON o.id = old.id
  WHERE f.id = old.id AND old.kind = 'result' AND s.is_upscale_upload = 0 AND r.workflow <> 'nbp-funnel';
  `,
  // Старые адаптивы хранят происхождение второго фото в истории каждой задачи.
  `
  ALTER TABLE result_files ADD COLUMN adaptive_source_folder TEXT;
  ALTER TABLE disk_uploads ADD COLUMN layout_date TEXT;
  WITH adaptive_files AS (
    SELECT f.id,
      coalesce(
        nullif(json_extract(i.sources, '$[1].sourceFolder'), ''),
        nullif(replace(json_extract(i.sources, '$[1].setName'), ' / ', '/'), ''),
        second_set.name,
        nbp_set.name
      ) AS folder
    FROM result_files f
    JOIN result_runs r ON r.id = f.run_id
    LEFT JOIN generation_job_items i ON i.result_file_id = f.id
    LEFT JOIN generation_jobs j ON j.id = r.id
    LEFT JOIN photo_sets second_set ON second_set.id = json_extract(j.input, '$.secondSetId')
    LEFT JOIN photo_sets nbp_set ON nbp_set.id = r.set_id AND r.workflow = 'nbp-funnel-adaptive'
    WHERE f.kind = 'result'
      AND r.workflow IN ('nbp-funnel-adaptive', 'gpt-funnel-adaptive', 'seedream-funnel-adaptive')
  )
  UPDATE result_files AS f SET adaptive_source_folder = a.folder
  FROM adaptive_files a WHERE a.id = f.id;
  `,
  `
  CREATE TABLE admin_credentials (
    login TEXT PRIMARY KEY NOT NULL,
    password_hash TEXT NOT NULL,
    revision TEXT NOT NULL
  );
  CREATE TABLE s3_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    encrypted TEXT NOT NULL
  );
  `,
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;

const getSchemaVersion = (db: DatabaseSync): number =>
  Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);

/** targetVersion — до какой версии дойти; меньше последней нужно только тестам миграций с данными. */
export const runMigrations = (db: DatabaseSync, targetVersion = MIGRATIONS.length): void => {
  for (let version = getSchemaVersion(db) + 1; version <= targetVersion; version++) {
    db.exec('BEGIN');

    try {
      db.exec(MIGRATIONS[version - 1]!);
      db.exec(`PRAGMA user_version = ${version}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
};
