import type { IntegrationName } from 'constants/settings';
import { INTEGRATIONS } from 'constants/settings';
import type { IIntegrationSecretsPort } from '~/core/secrets/application/ports/integration-secrets.port';
import type { IntegrationSecretInfoType } from '~/core/secrets/domain/types/integration-secret.type';

/** Ключи сервисов в памяти, без шифрования и БД, — для тестов тех, кто ключи читает. */
export class InMemoryIntegrationSecrets implements IIntegrationSecretsPort {
  private readonly values = new Map<IntegrationName, string>();

  constructor(initial: Partial<Record<IntegrationName, string>> = {}) {
    for (const [name, value] of Object.entries(initial) as [IntegrationName, string][])
      if (value) this.values.set(name, value);
  }

  async get(name: IntegrationName): Promise<string | null> {
    return this.values.get(name) ?? null;
  }

  async describe(): Promise<IntegrationSecretInfoType[]> {
    return INTEGRATIONS.map((name) => this.info(name, 'test'));
  }

  async set(name: IntegrationName, value: string, updatedBy: string) {
    this.values.set(name, value);

    return this.info(name, updatedBy);
  }

  async remove(name: IntegrationName, updatedBy: string) {
    this.values.delete(name);

    return this.info(name, updatedBy);
  }

  private info(name: IntegrationName, updatedBy: string): IntegrationSecretInfoType {
    return {
      name,
      configured: this.values.has(name),
      updatedAt: this.values.has(name) ? new Date() : null,
      updatedBy: this.values.has(name) ? updatedBy : null,
    };
  }
}
