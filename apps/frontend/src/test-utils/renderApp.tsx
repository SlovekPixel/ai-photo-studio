import { render } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { AuthSessionType, AuthUserType } from 'types/auth';
import { routes } from '~/router/routes';

/** Всё приложение (роуты generouted) на memory-роутере, начиная с `path`. */
export const renderApp = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  render(
    <AntdApp>
      <RouterProvider router={router} />
    </AntdApp>,
  );

  return router;
};

export const createSession = (user: Partial<AuthUserType> = {}): AuthSessionType => ({
  accessToken: 'access',
  user: { id: 'admin', login: 'admin', isAdmin: true, ...user },
  sessionExpiresAt: new Date(Date.now() + 12 * 3_600_000).toISOString(),
});
