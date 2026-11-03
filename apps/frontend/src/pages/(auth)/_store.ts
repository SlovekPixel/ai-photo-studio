import type { AuthSessionType, AuthUserType } from 'types/auth';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { notifyWarning } from '~/helpers/notify';
import * as authApi from './_api';

/** unknown — сессию ещё проверяем при старте; дальше либо authenticated, либо anonymous. */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

interface AuthStore {
  status: AuthStatus;
  user: AuthUserType | null;
  /** Access JWT живёт только в памяти: не в localStorage, недоступен после перезагрузки. */
  accessToken: string | null;
  setSession: (session: AuthSessionType) => void;
  clearAuth: () => void;
  /** Восстанавливает сессию по refresh-cookie после перезагрузки страницы. */
  restore: () => Promise<void>;
  logout: () => Promise<void>;
}

let sessionEndTimer: ReturnType<typeof setTimeout> | undefined;

export const useAuthStore = create<AuthStore>()(
  devtools(
    (set, get) => ({
      status: 'unknown',
      user: null,
      accessToken: null,
      setSession: ({ accessToken, user, sessionExpiresAt }) => {
        // сервер оборвёт сессию ровно в sessionExpiresAt — выходим в тот же момент, не дожидаясь запроса
        clearTimeout(sessionEndTimer);
        sessionEndTimer = setTimeout(
          () => {
            notifyWarning('Сессия завершена', 'Время сессии истекло, войдите снова');
            get().clearAuth();
          },
          Date.parse(sessionExpiresAt) - Date.now(),
        );

        set({ status: 'authenticated', user, accessToken }, false, 'setSession');
      },
      clearAuth: () => {
        clearTimeout(sessionEndTimer);
        set({ status: 'anonymous', user: null, accessToken: null }, false, 'clearAuth');
      },
      restore: async () => {
        try {
          get().setSession(await authApi.refresh());
        } catch {
          get().clearAuth();
        }
      },
      logout: async () => {
        // даже если сессия уже закончилась и сервер ответил ошибкой — локально выходим
        await authApi.logout().catch(() => undefined);
        get().clearAuth();
      },
    }),
    { name: 'auth', enabled: import.meta.env.DEV },
  ),
);
