import { useInterval, useMemoizedFn, useRequest } from 'ahooks';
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
export const useResultsFeed = (workflow: GenerationWorkflowName) => {
  const isAdmin = useIsAdmin();

  const load = async (known: readonly GenerationJobType[]) => {
    const { items } = await getGenerationJobs({
      page: 1,
      pageSize: RECENT_JOBS_COUNT,
      workflow,
      ...(isAdmin ? {} : { mine: true }),
    });
    const byId = new Map(known.map((job) => [job.id, job]));

    return Promise.all(
      items.map((summary) => {
        const cached = byId.get(summary.id);

        return cached && !isJobActive(cached.status) && cached.status === summary.status
          ? cached
          : getGenerationJob(summary.id);
      }),
    );
  };

  const { data, loading, mutate, refresh } = useRequest(() => load([]), {
    refreshDeps: [workflow, isAdmin],
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const jobs = data ?? [];
  const hasActive = jobs.some(({ status }) => isJobActive(status));

  const poll = useMemoizedFn(async () => {
    try {
      mutate(await load(jobs));
    } catch {
      // следующая сверка догонит
    }
  });
  useInterval(poll, hasActive ? POLLING_INTERVAL_MS : undefined);

  /** Результаты удалены здесь же — в ленте они сразу «удалены», без перечитывания. */
  const markDeleted = useMemoizedFn((jobId: string, fileIds: ReadonlySet<string>) =>
    mutate((current) =>
      current?.map((job) =>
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
    ),
  );

  return { jobs, loading, reload: refresh, markDeleted };
};
