import type { IntegrationName } from 'constants/settings';
import type { IntegrationsListType, IntegrationType } from 'types/settings';
import { api } from '~/apiInstance';

// проверка ключа — запрос к самому сервису: Comfy Cloud или Яндекс Диск могут отвечать не сразу
const SAVE_TIMEOUT_MS = 30_000;

export const getIntegrations = async () =>
  api.get('settings/integrations').json<IntegrationsListType>();

export const saveIntegrationKey = async (name: IntegrationName, value: string) =>
  api
    .put(`settings/integrations/${name}`, { json: { value }, timeout: SAVE_TIMEOUT_MS })
    .json<IntegrationType>();

export const deleteIntegrationKey = async (name: IntegrationName) =>
  api.delete(`settings/integrations/${name}`).json<IntegrationType>();
