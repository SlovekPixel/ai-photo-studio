import { routes as pageRoutes } from '@generouted/react-router/lazy';
import type { RouteObject } from 'react-router';
import { FullscreenSpin } from '~/components/FullscreenSpin';

/**
 * Роуты из src/pages (generouted, каждая страница — отдельный lazy-чанк).
 * HydrateFallback показывает спиннер, пока грузится чанк первой страницы.
 */
export const routes: RouteObject[] = pageRoutes.map((route) => ({
  ...route,
  HydrateFallback: FullscreenSpin,
}));
