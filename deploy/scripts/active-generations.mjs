// Сколько генераций сейчас выполняется. deploy.sh не перезапускает бэкенд посреди генерации:
// рестарт её прерывает («прервана перезапуском сервера»), а потраченные кредиты Comfy не вернуть.
// Ждущие в очереди не считаются — они переживают рестарт.
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const databasePath = process.env.DATABASE_PATH;

if (!databasePath) throw new Error('Не задан DATABASE_PATH');

// первый деплой: бэкенд ещё ни разу не запускался, базы нет
if (!existsSync(databasePath)) {
  console.log(0);
  process.exit(0);
}

const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  db.exec('PRAGMA busy_timeout = 5000');
  // база старше миграции генераций — значит, и генераций в ней нет
  const hasJobs = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'generation_jobs'")
    .get();
  const { count } = hasJobs
    ? db
        .prepare(
          "SELECT count(*) AS count FROM generation_jobs WHERE status IN ('running', 'stopping')",
        )
        .get()
    : { count: 0 };

  console.log(count);
} finally {
  db.close();
}
