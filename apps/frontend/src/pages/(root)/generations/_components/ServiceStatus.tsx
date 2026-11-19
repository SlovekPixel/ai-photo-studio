import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { Alert, Button } from 'antd';
import type { GenerationsStatusType } from 'types/generations';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { Link } from '~/router/router';

interface ServiceStatusProps {
  status: GenerationsStatusType | undefined;
  loading: boolean;
  onRefresh: () => void;
}

/**
 * Показывается, только когда что-то не так. Без ключа ComfyUI генерация невозможна: его задаёт администратор
 * в «Настройках» — ему ссылка туда. Ключ, Redis и Cloud могут появиться — всё можно проверить ещё раз.
 */
export const ServiceStatus = ({ status, loading, onRefresh }: ServiceStatusProps) => {
  const isAdmin = useIsAdmin();

  if (!status || (status.apiKeyConfigured && status.cloud.ok && status.queueAvailable)) return null;

  const refresh = (
    <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={onRefresh}>
      Проверить ещё раз
    </Button>
  );

  if (!status.apiKeyConfigured)
    return (
      <Alert
        type="error"
        showIcon
        title="Не задан ключ ComfyUI"
        description={
          isAdmin ? (
            <>
              Генерация недоступна: задайте ключ в <Link to="/settings">«Настройках»</Link>
            </>
          ) : (
            'Генерация недоступна, пока администратор не задаст ключ'
          )
        }
        action={refresh}
      />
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
