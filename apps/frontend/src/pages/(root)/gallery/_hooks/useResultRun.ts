import { useRequest } from 'ahooks';
import { getResultRun } from '../_api';

/** Результаты выбранной генерации набора. */
export const useResultRun = (setId: string | null, runId: string | null) => {
  const { data, loading } = useRequest(() => getResultRun(setId!, runId!), {
    ready: setId !== null && runId !== null,
    refreshDeps: [setId, runId],
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  // пока грузится другая генерация, результаты предыдущей не показываем
  return { run: data?.id === runId ? data : undefined, loading };
};
