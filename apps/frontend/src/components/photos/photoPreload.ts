import type { ApiContext } from '~/apiInstance';
import { useAuthStore } from '~/pages/(auth)/_store';

export type LoadFileType = (
  path: string,
  signal: AbortSignal,
  context?: ApiContext,
) => Promise<Blob>;

interface PreloadType {
  path: string;
  token: string;
  load: LoadFileType;
  controller: AbortController;
  promise?: Promise<Blob>;
  opened: boolean;
}

const MAX_BACKGROUND_REQUESTS = 2;
const PRELOAD_DELAY_MS = 450;
const PRELOAD_CONTEXT = { skipErrorToast: true, skipAuthRefresh: true, photoPreload: true };
const requests = new Map<string, PreloadType>();
const foreground = new Set<string>();
let active = 0;
let scheduled = false;

const requestKey = (token: string, path: string) => JSON.stringify([token, path]);

const canPreload = () => {
  const { connection } = navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  return (
    !document.hidden &&
    !connection?.saveData &&
    !connection?.effectiveType?.endsWith('2g') &&
    connection?.effectiveType !== '3g'
  );
};

const hasWaiting = () => {
  for (const { promise } of requests.values()) {
    if (!promise) return true;
  }
  return false;
};

const schedule = () => {
  if (scheduled || active >= MAX_BACKGROUND_REQUESTS || !hasWaiting()) return;
  scheduled = true;
  window.setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function')
      window.requestIdleCallback(startWaiting, { timeout: 1_000 });
    else startWaiting();
  }, PRELOAD_DELAY_MS);
};

function startWaiting() {
  scheduled = false;
  const token = useAuthStore.getState().accessToken;
  for (const [key, request] of requests) {
    if (active >= MAX_BACKGROUND_REQUESTS) break;
    if (request.promise) continue;
    if (request.token !== token || foreground.has(key) || !canPreload()) {
      requests.delete(key);
      continue;
    }

    active++;
    const finished = () => {
      if (requests.get(key) === request) requests.delete(key);
      request.promise = undefined;
      active--;
      schedule();
    };
    request.promise = Promise.resolve().then(() =>
      request.load(request.path, request.controller.signal, PRELOAD_CONTEXT),
    );
    void request.promise.then(finished, finished);
  }
}

/** После успешной загрузки оригинал остаётся в приватном HTTP-кэше браузера. */
export const prefetchPhoto = (path: string, load: LoadFileType): (() => void) | undefined => {
  const token = useAuthStore.getState().accessToken;
  if (!token || !canPreload()) return;
  const key = requestKey(token, path);
  if (requests.has(key) || foreground.has(key)) return;

  const request = { path, load, token, controller: new AbortController(), opened: false };
  requests.set(key, request);
  schedule();

  return () => {
    if (request.opened || requests.get(key) !== request) return;
    requests.delete(key);
    request.controller.abort();
  };
};

/** Просмотр продолжает начатую загрузку, а ожидание в фоновой очереди пропускает. */
export const loadOriginalPhoto = (path: string, signal: AbortSignal, load: LoadFileType) => {
  const token = useAuthStore.getState().accessToken;
  if (!token) return load(path, signal);

  const key = requestKey(token, path);
  const pending = requests.get(key);
  if (pending?.promise) {
    pending.opened = true;
    return pending.promise.catch((error) => {
      if (signal.aborted) throw error;
      return load(path, signal);
    });
  }

  foreground.add(key);
  requests.delete(key);
  return load(path, signal).finally(() => foreground.delete(key));
};
