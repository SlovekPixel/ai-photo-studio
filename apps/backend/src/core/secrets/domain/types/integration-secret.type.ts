import type { IntegrationName } from 'constants/settings';

/** Строка хранилища: ключ — зашифрованным; null — администратор его удалил. */
export interface StoredSecretType {
  name: IntegrationName;
  encrypted: string | null;
  updatedAt: Date;
  updatedBy: string;
}

/** Что известно о ключе сервиса без самого ключа — для «Настроек». */
export interface IntegrationSecretInfoType {
  name: IntegrationName;
  configured: boolean;
  /** null — ключ ни разу не задавали. */
  updatedAt: Date | null;
  updatedBy: string | null;
}
