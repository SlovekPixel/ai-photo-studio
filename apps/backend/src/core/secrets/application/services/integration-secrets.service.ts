import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { INTEGRATION_TITLES, INTEGRATIONS, type IntegrationName } from 'constants/settings';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';
import type { IIntegrationSecretsPort } from '~/core/secrets/application/ports/integration-secrets.port';
import {
  type ISecretCipherPort,
  SECRET_CIPHER_PORT,
} from '~/core/secrets/application/ports/secret-cipher.port';
import {
  type ISecretsRepositoryPort,
  SECRETS_REPOSITORY_PORT,
} from '~/core/secrets/application/ports/secrets-repository.port';
import type {
  IntegrationSecretInfoType,
  StoredSecretType,
} from '~/core/secrets/domain/types/integration-secret.type';

/** Устаревшие переменные .env, откуда ключи переносятся в «Настройки» при первом запуске. */
const LEGACY_ENV: Record<IntegrationName, keyof ConfigSchemaType> = {
  comfyui: 'COMFYUI_API_KEY',
  'yandex-disk': 'YANDEX_DISK_TOKEN',
};

/** Кто «задал» перенесённый ключ — в «Настройках» так и видно. */
export const LEGACY_ENV_AUTHOR = '.env';

/**
 * Ключи сервисов: в БД — зашифрованными, в памяти процесса — расшифрованными, чтобы не расшифровывать
 * на каждом запросе к Comfy. Инстанс бэкенда один, поэтому кэш меняется вместе с записью.
 */
@Injectable()
export class IntegrationSecretsService implements IIntegrationSecretsPort, OnModuleInit {
  private readonly logger = new Logger('Settings');
  private readonly cache = new Map<IntegrationName, string | null>();

  constructor(
    @Inject(SECRETS_REPOSITORY_PORT)
    private readonly repository: ISecretsRepositoryPort,
    @Inject(SECRET_CIPHER_PORT)
    private readonly cipher: ISecretCipherPort,
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.importFromEnv();
  }

  async get(name: IntegrationName): Promise<string | null> {
    if (this.cache.has(name)) return this.cache.get(name)!;

    const stored = await this.repository.find(name);
    const value = stored?.encrypted ? this.decrypt(stored) : null;
    this.cache.set(name, value);

    return value;
  }

  async describe(): Promise<IntegrationSecretInfoType[]> {
    const stored = new Map(
      (await this.repository.findAll()).map((secret) => [secret.name, secret]),
    );

    return Promise.all(
      INTEGRATIONS.map(async (name) => ({
        name,
        configured: (await this.get(name)) !== null,
        updatedAt: stored.get(name)?.updatedAt ?? null,
        updatedBy: stored.get(name)?.updatedBy ?? null,
      })),
    );
  }

  async set(
    name: IntegrationName,
    value: string,
    updatedBy: string,
  ): Promise<IntegrationSecretInfoType> {
    return this.save(name, value, updatedBy);
  }

  async remove(name: IntegrationName, updatedBy: string): Promise<IntegrationSecretInfoType> {
    return this.save(name, null, updatedBy);
  }

  private async save(
    name: IntegrationName,
    value: string | null,
    updatedBy: string,
  ): Promise<IntegrationSecretInfoType> {
    const secret: StoredSecretType = {
      name,
      encrypted: value === null ? null : this.cipher.encrypt(value, name),
      updatedAt: new Date(),
      updatedBy,
    };
    await this.repository.save(secret);
    this.cache.set(name, value);

    return { name, configured: value !== null, updatedAt: secret.updatedAt, updatedBy };
  }

  private decrypt(stored: StoredSecretType): string | null {
    const value = this.cipher.decrypt(stored.encrypted!, stored.name);
    if (value === null)
      this.logger.warn(
        `${INTEGRATION_TITLES[stored.name]} не расшифровывается — SETTINGS_ENCRYPTION_KEY сменили? ` +
          'Задайте ключ заново в «Настройках»',
      );

    return value;
  }

  /** Ключ из устаревшей переменной .env — в «Настройки», один раз: если там его ещё не задавали и не удаляли. */
  private async importFromEnv(): Promise<void> {
    for (const name of INTEGRATIONS) {
      const variable = LEGACY_ENV[name];
      const value = this.config.get(variable);
      if (typeof value !== 'string' || !value || (await this.repository.find(name))) continue;

      await this.save(name, value, LEGACY_ENV_AUTHOR);
      this.logger.warn(
        `${INTEGRATION_TITLES[name]} перенесён из ${variable} в «Настройки» — из .env его можно убрать`,
      );
    }
  }
}
