import { useRequest } from 'ahooks';
import { useStorageUsageStore } from '~/stores/storageUsageStore';

// генерации добавляют файлы сами, без действий пользователя, — шкала сверяется с бэкендом раз в минуту
const POLLING_INTERVAL_MS = 60_000;

/** Занятое место для шапки: при входе, при возврате на вкладку и раз в минуту, пока вкладку видно. */
export const useStorageUsage = () => {
  const refresh = useStorageUsageStore((state) => state.refresh);

  useRequest(refresh, {
    pollingInterval: POLLING_INTERVAL_MS,
    pollingWhenHidden: false,
    refreshOnWindowFocus: true,
    // запрос и так без уведомления: шкала просто подождёт следующей сверки
    onError: () => undefined,
  });

  return useStorageUsageStore((state) => state.usage);
};
