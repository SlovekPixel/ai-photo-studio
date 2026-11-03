import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api as appApi } from '~/apiInstance';
import { notifyError, notifyWarning } from '~/helpers/notify';
import { refresh } from '~/pages/(auth)/_api';
import { useAuthStore } from '~/pages/(auth)/_store';

vi.mock('~/helpers/notify', () => ({ notifyError: vi.fn(), notifyWarning: vi.fn() }));
vi.mock('~/pages/(auth)/_api', () => ({ refresh: vi.fn(), logout: vi.fn() }));

// В Node `Request` не понимает относительные URL — даём абсолютный origin, хуки те же
const api = appApi.extend({ baseUrl: 'http://localhost/' });

const admin = { id: 'admin', login: 'admin', isAdmin: true };
const sessionWith = (accessToken: string) => ({
  accessToken,
  user: admin,
  sessionExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const unauthorized = () =>
  json(401, { statusCode: 401, message: 'Токен доступа недействителен или истёк' });

/** fetch-заглушка: пускает только запросы с токеном `valid`. */
const fetchMock = vi.fn(async (request: Request) =>
  request.headers.get('Authorization') === 'Bearer valid'
    ? json(200, { ok: true })
    : unauthorized(),
);

describe('apiInstance', () => {
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(refresh).mockReset();
    vi.mocked(notifyError).mockReset();
    vi.mocked(notifyWarning).mockReset();
    useAuthStore.getState().clearAuth();
  });

  afterEach(() => {
    useAuthStore.getState().clearAuth();
    vi.unstubAllGlobals();
  });

  it('Должен подставлять access-токен из стора', async () => {
    useAuthStore.getState().setSession(sessionWith('valid'));

    await expect(api.get('ping').json()).resolves.toEqual({ ok: true });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('Должен на 401 обновить токен и повторить запрос с новым', async () => {
    useAuthStore.getState().setSession(sessionWith('expired'));
    vi.mocked(refresh).mockResolvedValue(sessionWith('valid'));

    await expect(api.get('ping').json()).resolves.toEqual({ ok: true });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState().accessToken).toBe('valid');
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('Должен выходить и предупреждать один раз, если refresh не удался', async () => {
    useAuthStore.getState().setSession(sessionWith('expired'));
    vi.mocked(refresh).mockRejectedValue(new Error('401'));

    const results = await Promise.allSettled([api.get('a'), api.get('b')]);

    expect(results.every(({ status }) => status === 'rejected')).toBe(true);
    expect(useAuthStore.getState().status).toBe('anonymous');
    expect(notifyWarning).toHaveBeenCalledTimes(1);
  });

  it('Должен не трогать токен для запросов авторизации', async () => {
    await expect(api.post('auth/login', { context: { skipAuthRefresh: true } })).rejects.toThrow();

    expect(refresh).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith('Токен доступа недействителен или истёк', undefined);
  });

  it('Должен показывать toast из единого формата ошибки бэка', async () => {
    fetchMock.mockResolvedValueOnce(
      json(500, { statusCode: 500, message: 'Не удалось', details: 'provider timeout' }),
    );

    await expect(api.get('ping')).rejects.toThrow();
    expect(notifyError).toHaveBeenCalledWith('Не удалось', 'provider timeout');
  });
});
