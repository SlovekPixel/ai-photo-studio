import { Readable } from 'node:stream';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { finished } from 'node:stream/promises';
import type { S3SettingsType, SaveS3SettingsType } from 'types/settings';
import { saveS3SettingsSchema } from 'types/settings/schemas';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { isSafeTransport } from '~/core/config/domain/rules/production-config.rule';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import {
  SECRET_CIPHER_PORT,
  type ISecretCipherPort,
} from '~/core/secrets/application/ports/secret-cipher.port';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import { readS3Environment } from '~/core/storage/application/services/read-s3-environment';
import { StorageActivityService } from '~/core/storage/application/services/storage-activity.service';
import { S3FileStorageAdapter } from './s3-file-storage.adapter';

const SETTINGS_CONTEXT = 's3-storage';

interface ConnectionType {
  adapter: S3FileStorageAdapter;
  config: SaveS3SettingsType;
  leases: number;
  retired: boolean;
}

const connect = (config: SaveS3SettingsType): ConnectionType => ({
  config,
  adapter: new S3FileStorageAdapter(config),
  leases: 0,
  retired: false,
});

/** Смена подключения атомарна для новых операций. Старые запросы и потоки заканчивают на прежнем клиенте. */
@Injectable()
export class ManagedS3StorageAdapter implements IFileStoragePort, OnModuleDestroy {
  private readonly logger = new Logger('S3');
  private active: ConnectionType;
  private saving = false;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT) config: IValidatedConfigPort,
    @Inject(SECRET_CIPHER_PORT) private readonly cipher: ISecretCipherPort,
    private readonly database: SqliteDatabase,
    private readonly activity: StorageActivityService,
  ) {
    const env = readS3Environment(config);
    this.active = connect(this.load(env));
  }

  async describe(): Promise<S3SettingsType> {
    const {
      adapter,
      config: { endpoint, region, bucket },
    } = this.active;
    return { endpoint, region, bucket, configured: await adapter.isConfigured() };
  }

  async save(config: SaveS3SettingsType): Promise<S3SettingsType> {
    if (!isSafeTransport(config.endpoint))
      throw new BadRequestException('Укажите HTTPS-адрес S3 API. HTTP доступен для localhost');
    if (this.saving) throw new ConflictException('Проверка настроек S3 уже идёт');

    this.saving = true;
    let unlock: (() => void) | undefined;
    let candidate: ConnectionType | undefined;
    try {
      const current = this.active;
      const sameTarget =
        current.config.endpoint === config.endpoint &&
        current.config.bucket === config.bucket &&
        (await current.adapter.isConfigured());
      let expected = new Map<string, number>();
      if (!sameTarget) {
        unlock = this.activity.beginSwitch();
        expected = this.inventory();
      }

      candidate = connect(config);
      await candidate.adapter.verify(expected);
      this.database
        .prepare(
          `
        INSERT INTO s3_settings (id, encrypted) VALUES (1, ?)
        ON CONFLICT(id) DO UPDATE SET encrypted = excluded.encrypted
      `,
        )
        .run(this.cipher.encrypt(JSON.stringify(config), SETTINGS_CONTEXT));
      this.active = candidate;
      this.activity.connectionChanged();
      candidate = undefined;
      this.retire(current);
      return this.describe();
    } finally {
      candidate?.adapter.onModuleDestroy();
      unlock?.();
      this.saving = false;
    }
  }

  isConfigured(): Promise<boolean> {
    return this.active.adapter.isConfigured();
  }

  async read(key: string): Promise<Readable | null> {
    const connection = this.active;
    connection.leases++;
    try {
      const stream = await connection.adapter.read(key);
      if (stream) {
        void finished(stream, { cleanup: true })
          .catch(() => undefined)
          .finally(() => this.release(connection));
        return stream;
      }
    } catch (error) {
      this.release(connection);
      throw error;
    }
    this.release(connection);
    return null;
  }

  put(key: string, data: Buffer, contentType: string): Promise<void> {
    return this.mutate((adapter) => adapter.put(key, data, contentType));
  }

  copy(sourceKey: string, targetKey: string): Promise<void> {
    return this.mutate((adapter) => adapter.copy(sourceKey, targetKey));
  }

  delete(keys: string[]): Promise<void> {
    return this.mutate((adapter) => adapter.delete(keys));
  }

  deleteByPrefix(prefix: string): Promise<void> {
    return this.mutate((adapter) => adapter.deleteByPrefix(prefix));
  }

  onModuleDestroy(): void {
    this.active.adapter.onModuleDestroy();
  }

  private load(env: SaveS3SettingsType): SaveS3SettingsType {
    const stored = this.database.prepare('SELECT encrypted FROM s3_settings WHERE id = 1').get();
    if (!stored) return env;

    const raw = this.cipher.decrypt(String(stored.encrypted), SETTINGS_CONTEXT);
    if (raw) {
      try {
        const parsed = saveS3SettingsSchema.safeParse(JSON.parse(raw));
        if (parsed.success && isSafeTransport(parsed.data.endpoint)) return parsed.data;
      } catch {
        // Повреждённую запись можно заменить через настройки.
      }
    }
    this.logger.warn('Настройки S3 не удалось прочитать. Сохраните параметры заново');
    return { ...env, accessKeyId: '', secretAccessKey: '' };
  }

  private inventory(): Map<string, number> {
    const jobs = this.database
      .prepare(
        `
      SELECT 1 FROM generation_jobs WHERE status IN ('queued', 'running', 'stopping') LIMIT 1
    `,
      )
      .get();
    if (jobs)
      throw new ConflictException('Дождитесь окончания генераций и повторите смену S3-бакета');
    const files = this.database
      .prepare(
        `
      SELECT storage_key, size FROM photos
      UNION ALL SELECT storage_key, size FROM result_files
      UNION ALL SELECT storage_key, size FROM logo_files
    `,
      )
      .all();
    return new Map(files.map((file) => [String(file.storage_key), Number(file.size)]));
  }

  private async mutate(action: (adapter: S3FileStorageAdapter) => Promise<void>): Promise<void> {
    const endMutation = this.activity.beginMutation();
    const connection = this.active;
    connection.leases++;
    try {
      await action(connection.adapter);
    } finally {
      this.release(connection);
      endMutation();
    }
  }

  private release(connection: ConnectionType): void {
    connection.leases--;
    if (connection.retired && connection.leases === 0) connection.adapter.onModuleDestroy();
  }

  private retire(connection: ConnectionType): void {
    connection.retired = true;
    if (connection.leases === 0) connection.adapter.onModuleDestroy();
  }
}
