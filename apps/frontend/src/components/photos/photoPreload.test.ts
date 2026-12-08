import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { loadOriginalPhoto, prefetchPhoto } from './photoPreload';

describe('Фоновая загрузка оригиналов', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    useAuthStore.setState({ accessToken: 'test-token' });
  });

  afterEach(async () => {
    useAuthStore.setState({ accessToken: null });
    await vi.runAllTimersAsync();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('Ограничивает фон двумя запросами и отменяет невидимое фото', async () => {
    const jobs: Array<{ path: string; signal: AbortSignal; finish: () => void }> = [];
    const load = vi.fn(
      (path: string, signal: AbortSignal) =>
        new Promise<Blob>((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
          jobs.push({ path, signal, finish: () => resolve(new Blob()) });
        }),
    );

    const stopFirst = prefetchPhoto('a', load);
    prefetchPhoto('b', load);
    prefetchPhoto('c', load);
    expect(load).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(500);
    expect(jobs.map(({ path }) => path)).toEqual(['a', 'b']);
    stopFirst?.();
    expect(jobs[0]?.signal.aborted).toBe(true);

    await vi.advanceTimersByTimeAsync(500);
    expect(jobs.map(({ path }) => path)).toEqual(['a', 'b', 'c']);
    for (const job of jobs) job.finish();
  });

  it('При открытии подхватывает существующий запрос, даже если плитка скрылась', async () => {
    const blob = new Blob(['original']);
    let finish!: (blob: Blob) => void;
    const load = vi.fn(
      (_path: string, _signal: AbortSignal) =>
        new Promise<Blob>((resolve) => {
          finish = resolve;
        }),
    );
    const stop = prefetchPhoto('a', load);
    await vi.advanceTimersByTimeAsync(500);

    const opened = loadOriginalPhoto('a', new AbortController().signal, load);
    stop?.();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]?.[1].aborted).toBe(false);
    finish(blob);
    await expect(opened).resolves.toBe(blob);
  });

  it('Запрашивает оригинал сразу, если фон ещё стоял в очереди', async () => {
    const blob = new Blob(['original']);
    const load = vi.fn(async () => blob);
    const signal = new AbortController().signal;
    prefetchPhoto('a', load);

    await expect(loadOriginalPhoto('a', signal, load)).resolves.toBe(blob);
    await vi.advanceTimersByTimeAsync(500);
    expect(load).toHaveBeenCalledExactlyOnceWith('a', signal);
  });
});
