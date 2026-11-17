import { useLatest, useMemoizedFn, useRequest } from 'ahooks';
import type { GenerationEditWorkflowName } from 'constants/generations';
import { isHTTPError } from 'ky';
import { useState } from 'react';
import type { EditGenerationType, GenerationJobType } from 'types/generations';
import { getGenerationJob, startResultEdit } from '../_api';

/** Как часто спрашивать ход правки: одна задача Comfy идёт десятки секунд. */
const POLL_INTERVAL_MS = 3_000;

const isActive = ({ status }: GenerationJobType) =>
  status === 'queued' || status === 'running' || status === 'stopping';

/**
 * Последняя запущенная из галереи правка и её ход — опросом. У пользователя одна генерация за раз,
 * поэтому и правка одна. Закончилась — onFinished: её файл уже в папке генерации.
 */
export const useResultEdit = (onFinished: (job: GenerationJobType) => void) => {
  const [job, setJob] = useState<GenerationJobType | null>(null);
  const onFinishedRef = useLatest(onFinished);

  useRequest(() => getGenerationJob(job!.id), {
    ready: job !== null && isActive(job),
    refreshDeps: [job?.id],
    pollingInterval: POLL_INTERVAL_MS,
    onSuccess: (fresh) => {
      setJob(fresh);
      if (!isActive(fresh)) onFinishedRef.current(fresh);
    },
    // сбой сети — спросим в следующий раз; правку удалили из истории — показывать нечего
    onError: (error) => {
      if (isHTTPError(error) && error.response.status === 404) setJob(null);
    },
  });

  /** Ошибка запуска (уже есть генерация, нет ключа) — исключением: окно правки остаётся открытым. */
  const start = useMemoizedFn(
    async (workflow: GenerationEditWorkflowName, payload: EditGenerationType) => {
      const started = await startResultEdit(workflow, payload);
      setJob(started);

      return started;
    },
  );

  const dismiss = useMemoizedFn(() => setJob(null));

  return { job, active: job !== null && isActive(job), start, dismiss };
};
