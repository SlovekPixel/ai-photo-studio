import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { runMigrations } from '~/core/database/infrastructure/migrations';

const IN_MEMORY = ':memory:';

/**
 * Соединение с SQLite (встроенный node:sqlite, без нативных зависимостей).
 * Открывается при создании провайдера — до того, как кто-то начнёт писать логи.
 */
@Injectable()
export class SqliteDatabase implements OnModuleDestroy {
  private readonly logger = new Logger(SqliteDatabase.name);
  private readonly db: DatabaseSync;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    const configuredPath = config.get('DATABASE_PATH');
    const location = configuredPath === IN_MEMORY ? IN_MEMORY : resolve(configuredPath);

    // в БД хэши паролей и журнал с IP: созданная папка — только для пользователя процесса (на Windows mode не действует)
    if (location !== IN_MEMORY) mkdirSync(dirname(location), { recursive: true, mode: 0o700 });

    this.db = new DatabaseSync(location);
    // до создания таблиц: тогда удалённые строки можно вернуть файлу через vacuum()
    this.db.exec('PRAGMA auto_vacuum = INCREMENTAL');
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA busy_timeout = 5000');
    // встроенные lower() и LIKE без учёта регистра понимают только ASCII — для кириллицы своя функция
    this.db.function('unicode_lower', { deterministic: true }, (value) =>
      typeof value === 'string' ? value.toLowerCase() : value,
    );
    runMigrations(this.db);

    this.logger.log(`SQLite открыта: ${location}`);
  }

  get isOpen(): boolean {
    return this.db.isOpen;
  }

  prepare(sql: string): StatementSync {
    return this.db.prepare(sql);
  }

  /**
   * Несколько операций одной транзакцией: исключение откатывает всё.
   * node:sqlite синхронный, поэтому между проверкой и записью внутри fn не вклинится другой запрос.
   */
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');

    try {
      const result = fn();
      this.db.exec('COMMIT');

      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** Возвращает файлу страницы, освободившиеся после массового удаления. */
  vacuum(): void {
    this.db.exec('PRAGMA incremental_vacuum');
  }

  onModuleDestroy(): void {
    if (this.db.isOpen) this.db.close();
  }
}
