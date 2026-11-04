// Снимок базы SQLite: VACUUM INTO даёт согласованную копию, не останавливая бэкенд (WAL — читатели ему не мешают).
// Запускает ai-photo-studio-backup.timer раз в сутки от пользователя сервиса; хранятся последние BACKUP_KEEP снимков.
// В базе — пользователи, опись наборов и история генераций: без неё файлы в бакете S3 остаются без описи.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SNAPSHOT_PREFIX = 'ai-photo-studio-';
const SNAPSHOT_SUFFIX = '.sqlite';

const databasePath = resolve(process.env.DATABASE_PATH ?? 'data/ai-photo-studio.sqlite');
const backupDir = resolve(process.env.BACKUP_DIR ?? join(dirname(databasePath), 'backups'));
const keep = Number(process.env.BACKUP_KEEP ?? 14);

if (!Number.isInteger(keep) || keep < 1)
  throw new Error(`BACKUP_KEEP: нужно целое ≥ 1, а не «${keep}»`);

// таймер включается при установке, а база появляется с первым запуском бэкенда
if (!existsSync(databasePath)) {
  console.log(`Базы ещё нет (${databasePath}) — снимать нечего`);
  process.exit(0);
}

// 2026-11-03T04:05:06.789Z → 2026-11-03_04-05-06: имена сортируются по времени
const stamp = new Date().toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '-');
const target = join(backupDir, `${SNAPSHOT_PREFIX}${stamp}${SNAPSHOT_SUFFIX}`);

mkdirSync(backupDir, { recursive: true, mode: 0o700 });

const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  db.exec('PRAGMA busy_timeout = 5000');
  db.prepare('VACUUM INTO ?').run(target);
} finally {
  db.close();
}

const snapshots = readdirSync(backupDir)
  .filter((name) => name.startsWith(SNAPSHOT_PREFIX) && name.endsWith(SNAPSHOT_SUFFIX))
  .sort();
const outdated = snapshots.slice(0, Math.max(0, snapshots.length - keep));

for (const name of outdated) rmSync(join(backupDir, name));

console.log(`Снимок базы: ${target}. Хранится снимков: ${snapshots.length - outdated.length}`);
