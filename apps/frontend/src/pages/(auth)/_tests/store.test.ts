import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../_store';

vi.mock('../_api', () => ({ refresh: vi.fn(), logout: vi.fn() }));

const SESSION_LENGTH = 12 * 3_600_000;

const createSession = () => ({
  accessToken: 'access',
  user: { id: 'admin', login: 'admin', isAdmin: true },
  sessionExpiresAt: new Date(Date.now() + SESSION_LENGTH).toISOString(),
});

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAuthStore.getState().clearAuth();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен выкидывать пользователя ровно в момент окончания сессии', () => {
    useAuthStore.getState().setSession(createSession());

    vi.advanceTimersByTime(SESSION_LENGTH - 1);
    expect(useAuthStore.getState().status).toBe('authenticated');

    vi.advanceTimersByTime(1);
    expect(useAuthStore.getState()).toMatchObject({
      status: 'anonymous',
      user: null,
      accessToken: null,
    });
  });

  it('Должен не обрывать сессию по старому таймеру после выхода и нового входа', () => {
    useAuthStore.getState().setSession(createSession());
    vi.advanceTimersByTime(SESSION_LENGTH / 2);

    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession(createSession());
    vi.advanceTimersByTime(SESSION_LENGTH / 2);

    expect(useAuthStore.getState().status).toBe('authenticated');
  });
});
