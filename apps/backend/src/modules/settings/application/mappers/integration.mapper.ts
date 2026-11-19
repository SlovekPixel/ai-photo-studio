import type { IntegrationType } from 'types/settings';
import type { IntegrationSecretInfoType } from '~/core/secrets/domain/types/integration-secret.type';

/** Что задано — без самого ключа: он с сервера не уходит никогда. */
export const toIntegration = (info: IntegrationSecretInfoType): IntegrationType => ({
  name: info.name,
  configured: info.configured,
  updatedAt: info.updatedAt?.toISOString() ?? null,
  updatedBy: info.updatedBy,
});
