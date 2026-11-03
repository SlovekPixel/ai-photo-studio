import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { Alert, Button } from 'antd';
import type { GenerationsStatusType } from 'types/generations';

interface ServiceStatusProps {
  status: GenerationsStatusType | undefined;
  loading: boolean;
  onRefresh: () => void;
}

/**
 * Показывается, только когда что-то не так. Без ключа генерация невозможна — это ошибка,
 * и повторная проверка не поможет до перезапуска; Redis и Cloud могут вернуться — их можно проверить ещё раз.
 */
export const ServiceStatus = ({ status, loading, onRefresh }: ServiceStatusProps) => {
  if (!status || (status.apiKeyConfigured && status.cloud.ok && status.queueAvailable)) return null;

  if (!status.apiKeyConfigured)
    return (
      <Alert
        type="error"
        showIcon
        title="Не задан API-ключ Comfy"
        description="Генерация недоступна: добавьте COMFYUI_API_KEY в .env и перезапустите бэкенд. Ключ создаётся на platform.comfy.org"
      />
    );

  const refresh = (
    <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={onRefresh}>
      Проверить ещё раз
    </Button>
  );

  if (!status.queueAvailable)
    return (
      <Alert
        type="error"
        showIcon
        title="Очередь генераций недоступна"
        description="Redis не отвечает — генерацию не поставить. Для разработки: docker compose up -d в корне проекта"
        action={refresh}
      />
    );

  return <Alert type="warning" showIcon title={status.cloud.message} action={refresh} />;
};
