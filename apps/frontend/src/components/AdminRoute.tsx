import type { PropsWithChildren } from 'react';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { Navigate } from '~/router/router';

/**
 * Админский раздел: остальных пользователей возвращает на главную.
 * Это только UX — данные защищает бэкенд (@IsAdmin() отвечает 403).
 */
export const AdminRoute = ({ children }: PropsWithChildren) => {
  const isAdmin = useIsAdmin();

  return isAdmin ? children : <Navigate to="/" replace />;
};
