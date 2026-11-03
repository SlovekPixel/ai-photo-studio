import { useAuthStore } from '~/pages/(auth)/_store';

/** Подписка на производный boolean: компонент не перерисовывается при смене остальных полей стора. */
export const useIsAdmin = () => useAuthStore((state) => state.user?.isAdmin === true);
