import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import type { IComfyCloudPort } from '~/modules/generations/application/ports/comfy-cloud.port';
import { waitForPrompt } from '~/modules/generations/application/services/wait-for-prompt';

const RESULT = { outputs: {}, preview: null };
const OPTIONS = { timeoutMs: 60_000, pollIntervalMs: 0 };

describe('waitForPrompt', () => {
  it('Должен ждать результат и сообщать только о смене фазы', async () => {
    const client = mock<IComfyCloudPort>();
    client.getState
      .mockResolvedValueOnce({ phase: 'queued' })
      .mockResolvedValueOnce({ phase: 'running' })
      .mockResolvedValueOnce({ phase: 'running' })
      .mockResolvedValueOnce({ phase: 'done', result: RESULT });
    const onPhase = vi.fn(async () => undefined);

    await expect(
      waitForPrompt(client, 'p1', { ...OPTIONS, initialPhase: 'queued', onPhase }),
    ).resolves.toBe(RESULT);
    expect(onPhase.mock.calls).toEqual([['running']]);
  });

  it('Должен отдавать ошибку workflow как есть — с понятной причиной', async () => {
    const client = mock<IComfyCloudPort>();
    const error = createComfyError('insufficient-credits');
    client.getState.mockResolvedValue({ phase: 'failed', error });

    await expect(waitForPrompt(client, 'p1', OPTIONS)).rejects.toBe(error);
  });

  it('Должен переживать разовый сбой связи и продолжать опрос', async () => {
    const client = mock<IComfyCloudPort>();
    client.getState
      .mockRejectedValueOnce(createComfyError('request-failed', 'нет ответа за 10 с'))
      .mockResolvedValueOnce({ phase: 'done', result: RESULT });

    await expect(waitForPrompt(client, 'p1', OPTIONS)).resolves.toBe(RESULT);
  });

  it('Должен сразу бросать, если Cloud недоступен', async () => {
    const client = mock<IComfyCloudPort>();
    client.getState.mockRejectedValue(createComfyError('cloud-unavailable'));

    await expect(waitForPrompt(client, 'p1', OPTIONS)).rejects.toMatchObject({
      code: 'cloud-unavailable',
    });
    expect(client.getState).toHaveBeenCalledTimes(1);
  });

  it('Должен бросать по таймауту с объяснением', async () => {
    const client = mock<IComfyCloudPort>();
    client.getState.mockResolvedValue({ phase: 'running' });

    await expect(waitForPrompt(client, 'p1', { ...OPTIONS, timeoutMs: 0 })).rejects.toMatchObject({
      code: 'timeout',
      message: 'ComfyUI не успел выполнить workflow',
      details: expect.stringContaining('COMFYUI_WORKFLOW_TIMEOUT'),
    });
  });
});
