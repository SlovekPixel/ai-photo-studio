import { useRequest } from 'ahooks';
import { getLogoRun } from '../_api';

/** Фото с логотипом выбранного «архива». */
export const useLogoRun = (runId: string | null) => {
  const { data, loading, refresh } = useRequest(() => getLogoRun(runId!), {
    ready: runId !== null,
    refreshDeps: [runId],
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  // пока грузится другой архив, фото прежнего не показываем
  return { run: data?.id === runId ? data : undefined, loading, refresh };
};
