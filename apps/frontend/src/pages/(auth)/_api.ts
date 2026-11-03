import type { AuthSessionType, LoginType } from 'types/auth';
import { api, type ApiContext } from '~/apiInstance';

// 401 от этих эндпоинтов — ответ по существу, обновлять access-токен тут нечем
const authContext: ApiContext = { skipAuthRefresh: true };
const silentAuthContext: ApiContext = { skipAuthRefresh: true, skipErrorToast: true };

export const login = async (credentials: LoginType) =>
  api.post('auth/login', { json: credentials, context: authContext }).json<AuthSessionType>();

let refreshInFlight: Promise<AuthSessionType> | null = null;

/**
 * Single-flight: параллельные вызовы ждут один и тот же запрос. Refresh-токен одноразовый
 * (ротация), и второй параллельный refresh с тем же токеном был бы лишним.
 */
export const refresh = (): Promise<AuthSessionType> => {
  refreshInFlight ??= api
    .post('auth/refresh', { context: silentAuthContext })
    .json<AuthSessionType>()
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
};

export const logout = async () => {
  await api.post('auth/logout', { context: silentAuthContext });
};

export const reportActivity = async () => {
  await api.post('auth/activity', { context: { skipErrorToast: true } });
};
