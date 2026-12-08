import ky from 'ky';
import type { ErrorResponseType } from 'types/errors';
import { notifyError, notifyWarning } from '~/helpers/notify';
import { refresh } from '~/pages/(auth)/_api';
import { useAuthStore } from '~/pages/(auth)/_store';

export const PREFIX_URL = '/api';

/** Флаги для отдельного запроса: `api.get(url, { context: { skipErrorToast: true } })`. */
// type, а не interface: ky ждёт Record<string, unknown>, а interface не совместим с index-сигнатурой
export type ApiContext = {
  /** Не показывать глобальный toast — ошибку обработает вызывающий код. */
  skipErrorToast?: boolean;
  /** Не обновлять access-токен на 401 — для самих запросов авторизации. */
  skipAuthRefresh?: boolean;
  /** Оригинал фото запрашивается в фоне после показа миниатюры. */
  photoPreload?: boolean;
};

const isErrorResponse = (body: unknown): body is ErrorResponseType =>
  typeof body === 'object' &&
  body !== null &&
  'message' in body &&
  typeof body.message === 'string';

/** Новый access-токен по refresh-cookie; не вышло — выход с одним предупреждением. */
export const refreshAccessToken = async (): Promise<string> => {
  try {
    const session = await refresh();
    useAuthStore.getState().setSession(session);

    return session.accessToken;
  } catch (error) {
    // параллельные запросы падают разом — сообщаем один раз, пока статус ещё authenticated
    if (useAuthStore.getState().status === 'authenticated')
      notifyWarning('Сессия завершена', 'Войдите снова');

    useAuthStore.getState().clearAuth();
    throw error;
  }
};

export const api = ky.create({
  prefix: PREFIX_URL,
  // Автоповторов нет (methods: []). Лимит 1 нужен только для ky.retry после обновления токена:
  // принудительный повтор тоже упирается в limit.
  retry: { limit: 1, methods: [] },
  hooks: {
    beforeRequest: [
      ({ request }) => {
        const { accessToken } = useAuthStore.getState();
        if (accessToken) request.headers.set('Authorization', `Bearer ${accessToken}`);
      },
    ],
    afterResponse: [
      // 1. 401 → refresh (single-flight) → повтор запроса с новым токеном
      async ({ request, response, options, retryCount }) => {
        const context: ApiContext = options.context;
        if (response.status !== 401 || retryCount > 0 || context.skipAuthRefresh) return;

        const accessToken = await refreshAccessToken();
        const headers = new Headers(request.headers);
        headers.set('Authorization', `Bearer ${accessToken}`);

        return ky.retry({ request: new Request(request, { headers }), code: 'TOKEN_REFRESHED' });
      },
      // 2. глобальный toast из единого формата ошибки бэка
      async ({ response, options }) => {
        const context: ApiContext = options.context;
        if (response.ok || context.skipErrorToast) return;

        const body: unknown = await response
          .clone()
          .json()
          .catch(() => null);

        if (isErrorResponse(body)) notifyError(body.message, body.details);
        else notifyError('Ошибка запроса', `${response.status} ${response.statusText}`);
      },
    ],
  },
});
