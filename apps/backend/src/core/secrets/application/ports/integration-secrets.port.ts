import type { IntegrationName } from 'constants/settings';
import type { IntegrationSecretInfoType } from '~/core/secrets/domain/types/integration-secret.type';

export const INTEGRATION_SECRETS_PORT = Symbol('IIntegrationSecretsPort');

/**
 * Ключи внешних сервисов (Comfy, Яндекс Диск), которые администратор задаёт в «Настройках».
 * Хранятся только на сервере и только зашифрованными; наружу отдаётся лишь, задан ли ключ.
 */
export interface IIntegrationSecretsPort {
  /** Ключ сервиса для запроса к нему; null — не задан или не расшифровывается (сменили ключ шифрования). */
  get(name: IntegrationName): Promise<string | null>;
  /** Задан ли каждый ключ, когда и кем изменён — без самих ключей. */
  describe(): Promise<IntegrationSecretInfoType[]>;
  /** Задаёт или заменяет ключ; updatedBy — ник администратора. */
  set(name: IntegrationName, value: string, updatedBy: string): Promise<IntegrationSecretInfoType>;
  remove(name: IntegrationName, updatedBy: string): Promise<IntegrationSecretInfoType>;
}
