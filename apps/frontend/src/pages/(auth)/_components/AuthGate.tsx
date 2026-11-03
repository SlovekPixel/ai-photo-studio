import type { PropsWithChildren } from 'react';
import { FullscreenSpin } from '~/components/FullscreenSpin';
import { Navigate } from '~/router/router';
import { useAuthStore } from '../_store';

/** Пускает внутрь только с активной сессией. Пока сессия восстанавливается — спиннер. */
export const AuthGate = ({ children }: PropsWithChildren) => {
  const status = useAuthStore((state) => state.status);

  if (status === 'unknown') return <FullscreenSpin />;
  if (status === 'anonymous') return <Navigate to="/login" replace />;

  return children;
};
