import { useRequest } from 'ahooks';
import { getYandexDiskStatus } from '~/stores/diskUploadsApi';

/** Ключ кэша ahooks: общий для всех кнопок выгрузки. Тесты сбрасывают его через clearCache. */
export const YANDEX_DISK_STATUS_CACHE_KEY = 'yandex-disk-status';

// токен задаёт администратор в «Настройках» — у остальных кнопка узнаёт о нём при следующем показе
const STALE_TIME_MS = 60_000;

/**
 * Подключён ли Яндекс Диск. Ответ общий для всех кнопок и живёт минуту; «Настройки» сбрасывают его сразу.
 * undefined — ещё не ответил или не ответил вовсе: тогда кнопка не блокируется, ответит сама выгрузка.
 */
export const useYandexDiskStatus = () => {
  const { data } = useRequest(getYandexDiskStatus, {
    cacheKey: YANDEX_DISK_STATUS_CACHE_KEY,
    staleTime: STALE_TIME_MS,
    onError: () => undefined,
  });

  return data;
};
