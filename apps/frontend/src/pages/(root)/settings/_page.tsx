import { clearCache, useRequest } from 'ahooks';
import { App, Flex, Spin, Typography } from 'antd';
import { INTEGRATION_TITLES, type IntegrationName } from 'constants/settings';
import type { IntegrationType } from 'types/settings';
import { YANDEX_DISK_STATUS_CACHE_KEY } from '~/hooks/useYandexDiskStatus';
import { GENERATIONS_STATUS_CACHE_KEY } from '../generations/_hooks/useGenerationsStatus';
import { deleteIntegrationKey, getIntegrations, saveIntegrationKey } from './_api';
import { AdminPasswordCard } from './_components/AdminPasswordCard';
import { S3SettingsCard } from './_components/S3SettingsCard';
import { IntegrationKeyCard } from './_components/IntegrationKeyCard';

/** Ключ сменился — генерация и кнопка выгрузки на этой вкладке перепроверят готовность. */
const forgetStatuses = () => {
  clearCache(GENERATIONS_STATUS_CACHE_KEY);
  clearCache(YANDEX_DISK_STATUS_CACHE_KEY);
};

/** «Настройки» администратора: ключи внешних сервисов. Сами ключи сюда не приходят — только задан ли. */
export const SettingsPage = () => {
  const { message } = App.useApp();
  const { data, mutate } = useRequest(getIntegrations, {
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  const replace = (updated: IntegrationType) => {
    mutate(
      (current) =>
        current && {
          items: current.items.map((item) => (item.name === updated.name ? updated : item)),
        },
    );
    forgetStatuses();
  };

  const handleSave = async (name: IntegrationName, value: string) => {
    replace(await saveIntegrationKey(name, value));
    void message.success(`${INTEGRATION_TITLES[name]}: сохранён`);
  };

  const handleDelete = async (name: IntegrationName) => {
    replace(await deleteIntegrationKey(name));
    void message.success(`${INTEGRATION_TITLES[name]}: удалён`);
  };

  return (
    <>
      <Typography.Title level={2}>Настройки</Typography.Title>
      <Flex vertical gap="large">
        <AdminPasswordCard />
        <S3SettingsCard />
        {data ? (
          <Flex vertical gap="large">
            {data.items.map((integration) => (
              <IntegrationKeyCard
                key={integration.name}
                integration={integration}
                onSave={(value) => handleSave(integration.name, value)}
                onDelete={() => handleDelete(integration.name)}
              />
            ))}
          </Flex>
        ) : (
          <Flex justify="center">
            <Spin />
          </Flex>
        )}
      </Flex>
    </>
  );
};
