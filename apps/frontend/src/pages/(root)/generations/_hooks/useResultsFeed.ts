import { useInterval, useLatest, useMemoizedFn, useRequest } from 'ahooks';
import type { GenerationWorkflowName } from 'constants/generations';
import type { GenerationJobType } from 'types/generations';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { getGenerationJob, getGenerationJobs } from '../_api';
import { RECENT_JOBS_COUNT } from '../_constants';
import { isJobActive } from '../_helpers/applyJobEvent';

/** Как часто сверять ленту, пока в ней есть идущая генерация. */
const POLLING_INTERVAL_MS = 3_000;

/**
 * Последние генерации сценария целиком — с задачами, для ленты результатов. Пользователю — свои,
 * администратору — всех. Пока что-то идёт, лента сверяется сама; закончившиеся генерации при этом
 * не перечитываются — только новые и идущие.
 */
export const useResultsFeed = (workflow: GenerationWorkflowName, page: number) => {
  const isAdmin = useIsAdmin();
  const latestPage = useLatest(page);

  const load = async (known: readonly GenerationJobType[]) => {
    const { items, total } = await getGenerationJobs({
      page,
      pageSize: RECENT_JOBS_COUNT,
      workflow,
      ...(isAdmin ? {} : { mine: true }),
    });
    const byId = new Map(known.map((job) => [job.id, job]));

    const jobs = await Promise.all(
      items.map((summary) => {
        const cached = byId.get(summary.id);

        return cached && !isJobActive(cached.status) && cached.status === summary.status
          ? cached
          : getGenerationJob(summary.id);
      }),
    );
    return { jobs, total };
  };

  const { data, loading, mutate, refresh } = useRequest(() => load([]), {
    refreshDeps: [workflow, isAdmin, page],
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const jobs = data?.jobs ?? [];
  const hasActive = jobs.some(({ status }) => isJobActive(status));

  const poll = useMemoizedFn(async () => {
    try {
      const updated = await load(jobs);
      if (latestPage.current === page) mutate(updated);
    } catch {
      // следующая сверка догонит
    }
  });
  useInterval(poll, hasActive && !loading ? POLLING_INTERVAL_MS : undefined);

  /** Результаты удалены здесь же — в ленте они сразу «удалены», без перечитывания. */
  const markDeleted = useMemoizedFn((jobId: string, fileIds: ReadonlySet<string>) =>
    mutate(
      (current) =>
        current && {
          ...current,
          jobs: current.jobs.map((job) =>
            job.id === jobId
              ? {
                  ...job,
                  items: job.items.map((item) =>
                    item.result?.fileId && fileIds.has(item.result.fileId)
                      ? { ...item, result: { ...item.result, fileId: null, deleted: true } }
                      : item,
                  ),
                }
              : job,
          ),
        },
    ),
  );

  return { jobs, total: data?.total ?? 0, loading, reload: refresh, markDeleted };
};
