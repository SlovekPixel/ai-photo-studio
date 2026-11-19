import type { IntegrationName } from 'constants/settings';
import type { StoredSecretType } from '~/core/secrets/domain/types/integration-secret.type';

export const SECRETS_REPOSITORY_PORT = Symbol('ISecretsRepositoryPort');

/** Зашифрованные ключи сервисов. Расшифровкой занимается не хранилище. */
export interface ISecretsRepositoryPort {
  /** null — ключ ни разу не задавали (удалённый — строка с encrypted: null). */
  find(name: IntegrationName): Promise<StoredSecretType | null>;
  findAll(): Promise<StoredSecretType[]>;
  /** Записывает или заменяет строку ключа. */
  save(secret: StoredSecretType): Promise<void>;
}
