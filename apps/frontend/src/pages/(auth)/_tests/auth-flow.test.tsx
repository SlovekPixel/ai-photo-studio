import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '~/router/routes';
import * as authApi from '../_api';
import { useAuthStore } from '../_store';

vi.mock('../_api', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  refresh: vi.fn(),
  reportActivity: vi.fn(),
}));

const admin = { id: 'admin', login: 'admin', isAdmin: true };
const session = {
  accessToken: 'access',
  user: admin,
  sessionExpiresAt: new Date(Date.now() + 12 * 3_600_000).toISOString(),
};

const renderApp = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  render(
    <AntdApp>
      <RouterProvider router={router} />
    </AntdApp>,
  );

  return router;
};

describe('Авторизация', () => {
  beforeEach(() => {
    vi.mocked(authApi.login).mockReset();
    vi.mocked(authApi.logout).mockReset().mockResolvedValue(undefined);
    vi.mocked(authApi.refresh).mockReset();
    vi.mocked(authApi.reportActivity).mockReset().mockResolvedValue(undefined);
    useAuthStore.getState().clearAuth();
    useAuthStore.setState({ status: 'unknown' });
  });

  it('Должен отправлять гостя с главной на /login', async () => {
    vi.mocked(authApi.refresh).mockRejectedValue(new Error('401'));

    // как в main.tsx: восстановление сессии до рендера
    await useAuthStore.getState().restore();
    const router = renderApp('/');

    // первый показ ждёт ленивый чанк роута: при общем прогоне с бэкендом это дольше секунды
    expect(
      await screen.findByRole('button', { name: 'Войти' }, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('Должен восстанавливать сессию по refresh-cookie и пускать на главную', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue(session);

    await useAuthStore.getState().restore();
    const router = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(useAuthStore.getState().accessToken).toBe('access');
  });

  it('Должен после входа admin/admin перекидывать на главную', async () => {
    vi.mocked(authApi.login).mockResolvedValue(session);
    useAuthStore.setState({ status: 'anonymous' });
    const router = renderApp('/login');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Логин'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), 'admin');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(authApi.login).toHaveBeenCalledWith({ login: 'admin', password: 'admin' });
  });

  it('Должен оставлять на /login при неверных данных', async () => {
    vi.mocked(authApi.login).mockRejectedValue(new Error('401'));
    useAuthStore.setState({ status: 'anonymous' });
    const router = renderApp('/login');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Логин'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(authApi.login).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Войти' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('Должен уводить с /login на главную, если сессия уже есть', async () => {
    useAuthStore.getState().setSession(session);
    const router = renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('Должен возвращать на /login после выхода', async () => {
    useAuthStore.getState().setSession(session);
    const router = renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Выйти/ }));

    expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(authApi.logout).toHaveBeenCalled();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
