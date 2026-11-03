import { setTimeout as sleep } from 'node:timers/promises';
import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import type { IComfyCloudPort } from '~/modules/generations/application/ports/comfy-cloud.port';
import { ComfyError } from '~/modules/generations/domain/errors/comfy.error';
import type { ComfyPromptResultType } from '~/modules/generations/domain/types/comfy.type';

type WaitingPhaseType = 'queued' | 'running';

interface WaitForPromptOptionsType {
  timeoutMs: number;
  pollIntervalMs: number;
  /** Прерывает ожидание при остановке сервера. */
  signal?: AbortSignal;
  /** Фаза, в которой workflow уже показан пользователю: о ней не сообщаем повторно. */
  initialPhase?: WaitingPhaseType;
  onPhase?: (phase: WaitingPhaseType) => Promise<void>;
}

const formatDuration = (ms: number) =>
  ms >= 60_000 ? `${Math.round(ms / 60_000)} мин` : `${Math.round(ms / 1000)} с`;

/**
 * Опрашивает ComfyUI, пока workflow не закончится: возвращает результат или бросает ComfyError.
 * Разовый сбой связи посреди ожидания задачу не валит — опрос повторяется до дедлайна.
 */
export const waitForPrompt = async (
  client: Pick<IComfyCloudPort, 'getState'>,
  promptId: string,
  { timeoutMs, pollIntervalMs, signal, initialPhase, onPhase }: WaitForPromptOptionsType,
): Promise<ComfyPromptResultType> => {
  const deadline = Date.now() + timeoutMs;
  let phase = initialPhase;
  let lastFailure: ComfyError | null = null;

  for (;;) {
    const state = await client.getState(promptId, signal).catch((error: unknown) => {
      if (!(error instanceof ComfyError) || error.code !== 'request-failed') throw error;

      lastFailure = error;
      return null;
    });

    if (state?.phase === 'done') return state.result;
    if (state?.phase === 'failed') throw state.error;

    if (state && state.phase !== phase) {
      phase = state.phase;
      await onPhase?.(state.phase);
    }

    if (Date.now() >= deadline)
      throw createComfyError(
        'timeout',
        [
          `Workflow ${promptId}: нет результата за ${formatDuration(timeoutMs)} (COMFYUI_WORKFLOW_TIMEOUT)`,
          (lastFailure as ComfyError | null)?.details,
        ]
          .filter(Boolean)
          .join('\n'),
      );

    await sleep(pollIntervalMs, undefined, { signal });
  }
};
