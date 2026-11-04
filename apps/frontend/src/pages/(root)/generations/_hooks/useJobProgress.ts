import { useLatest, useMemoizedFn } from 'ahooks';
import { useEffect, useState } from 'react';
import type { GenerationJobSummaryType, GenerationJobType } from 'types/generations';
import { EventStreamError } from '~/eventStream';
import { useAuthStore } from '~/pages/(auth)/_store';
import { watchGenerationJob } from '../_api';
import { applyJobEvent, isJobActive } from '../_helpers/applyJobEvent';

/** Пауза перед переподключением после сбоя сети. */
const RECONNECT_DELAY_MS = 3_000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

interface ProgressStateType {
  jobId: string | null;
  job: GenerationJobType | null;
  /** Генерации нет: её удалили из истории. */
  missing: boolean;
}

/**
 * Ход генерации из SSE-потока. Сервер закрывает поток не реже срока access-токена —
 * тогда сразу переподключаемся и получаем свежий снимок; после сбоя сети — через паузу.
 */
export const useJobProgress = (
  jobId: string | null,
  onChange?: (job: GenerationJobSummaryType) => void,
) => {
  const [state, setState] = useState<ProgressStateType>({ jobId, job: null, missing: false });
  const onChangeRef = useLatest(onChange);

  useEffect(() => {
    if (!jobId) return;

    const controller = new AbortController();
    const { signal } = controller;

    const follow = async () => {
      let finished = false;

      while (!finished && !signal.aborted) {
        try {
          for await (const event of watchGenerationJob(jobId, signal)) {
            setState((current) => ({
              jobId,
              missing: false,
              job: applyJobEvent(current.jobId === jobId ? current.job : null, event),
            }));
            onChangeRef.current?.(event.job);
            finished = !isJobActive(event.job.status);
          }
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof EventStreamError && error.status === 404) {
            setState({ jobId, job: null, missing: true });
            return;
          }
          // сессия закончилась — интерфейс уже ведёт на вход
          if (useAuthStore.getState().status !== 'authenticated') return;

          await sleep(RECONNECT_DELAY_MS, signal);
        }
      }
    };

    void follow();

    return () => controller.abort();
  }, [jobId, onChangeRef]);

  /**
   * Результат удалён: задача остаётся, но без файла — так же её отдаст и сервер.
   * Поток закончившейся генерации уже закрыт, поэтому правим на месте.
   */
  const forgetResult = useMemoizedFn((fileId: string) =>
    setState((current) => {
      if (!current.job) return current;

      const items = current.job.items.map((item) =>
        item.result?.fileId === fileId
          ? { ...item, result: { ...item.result, fileId: null, deleted: true } }
          : item,
      );

      return { ...current, job: { ...current.job, items } };
    }),
  );

  // пока поток новой генерации не прислал снимок, старую не показываем
  return state.jobId === jobId
    ? { ...state, forgetResult }
    : { jobId, job: null, missing: false, forgetResult };
};
