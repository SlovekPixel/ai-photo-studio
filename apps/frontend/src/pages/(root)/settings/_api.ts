import type { IntegrationName } from 'constants/settings';
import type {
  ChangeAdminPasswordType,
  IntegrationsListType,
  IntegrationType,
  S3SettingsType,
  SaveS3SettingsType,
} from 'types/settings';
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

export const changeAdminPassword = async (json: ChangeAdminPasswordType) => {
  await api.put('settings/password', { json, retry: 0 });
};

export const getS3Settings = () => api.get('settings/storage').json<S3SettingsType>();

export const saveS3Settings = (json: SaveS3SettingsType) =>
  api.put('settings/storage', { json, timeout: 50_000, retry: 0 }).json<S3SettingsType>();
