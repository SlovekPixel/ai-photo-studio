import { useMemoizedFn, useRequest } from 'ahooks';
import type { ResultRunType } from 'types/gallery';
import { getResultRun } from '../_api';

/** Результаты выбранной генерации набора. */
export const useResultRun = (setId: string | null, runId: string | null) => {
  const { data, loading, mutate, refresh } = useRequest(() => getResultRun(setId!, runId!), {
    ready: setId !== null && runId !== null,
    refreshDeps: [setId, runId],
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  /** Результат удалён: убрать его на месте, у генерации — новые числа. */
  const forgetFile = useMemoizedFn((fileId: string, run: ResultRunType) =>
    mutate(
      (current) =>
        current &&
        (current.id === run.id
          ? { ...current, ...run, files: current.files.filter(({ id }) => id !== fileId) }
          : current),
    ),
  );

  // пока грузится другая генерация, результаты предыдущей не показываем
  return { run: data?.id === runId ? data : undefined, loading, refresh, forgetFile };
};
