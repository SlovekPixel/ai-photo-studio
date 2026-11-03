import { useMemoizedFn, useRequest } from 'ahooks';
import type { GenerationJobSummaryType } from 'types/generations';
import { getGenerationJobs } from '../_api';
import { RECENT_JOBS_COUNT } from '../_constants';

const RECENT_OWN_JOBS = { page: 1, pageSize: RECENT_JOBS_COUNT, mine: true };

/**
 * Свои последние генерации — все остальные в истории. Ход выбранной приходит потоком —
 * список правится им же, без перезапроса.
 */
export const useGenerationJobs = () => {
  const { data, loading, refresh, mutate } = useRequest(() => getGenerationJobs(RECENT_OWN_JOBS), {
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  /** Новая генерация — в начало списка, известная — на своё место. */
  const upsert = useMemoizedFn((job: GenerationJobSummaryType) =>
    mutate((current) => {
      const items = current?.items ?? [];
      const index = items.findIndex(({ id }) => id === job.id);

      return {
        ...RECENT_OWN_JOBS,
        total: (current?.total ?? 0) + (index === -1 ? 1 : 0),
        items: index === -1 ? [job, ...items].slice(0, RECENT_JOBS_COUNT) : items.with(index, job),
      };
    }),
  );

  return { jobs: data?.items ?? [], loading, refresh, upsert };
};
