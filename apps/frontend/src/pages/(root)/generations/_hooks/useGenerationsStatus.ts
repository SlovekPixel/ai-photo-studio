import { clearCache, useRequest } from 'ahooks';
import { getGenerationsStatus } from '../_api';

/** Ключ кэша ahooks: общий для страниц всех сценариев. Тесты сбрасывают его через clearCache. */
export const GENERATIONS_STATUS_CACHE_KEY = 'generations-status';

/**
 * Готовность Comfy Cloud и ключа — проверяется один раз за работу приложения: страницы сценариев
 * берут результат из кэша. Перепроверить можно только кнопкой, когда что-то не так.
 */
export const useGenerationsStatus = () => {
  const { data, loading, refresh } = useRequest(getGenerationsStatus, {
    cacheKey: GENERATIONS_STATUS_CACHE_KEY,
    // -1 — кэш не устаревает: при переходе между сценариями запроса нет
    staleTime: -1,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  // при вечном кэше ahooks отдаёт его и на refresh — без сброса повторной проверки не будет
  const recheck = () => {
    clearCache(GENERATIONS_STATUS_CACHE_KEY);
    refresh();
  };

  return { status: data, loading, refresh: recheck };
};
