import { useMemoizedFn, useRequest } from 'ahooks';
import type { LogoRunType } from 'types/logo-overlay';
import { getLogoRuns } from '../_api';

/** «Архивы»: свои, а администратору — всех. Новый запуск — первым. */
export const useLogoRuns = () => {
  const { data, loading, mutate } = useRequest(getLogoRuns, {
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  const upsert = useMemoizedFn((run: LogoRunType) =>
    mutate((current) => {
      const items = current?.items ?? [];

      return {
        items: items.some(({ id }) => id === run.id)
          ? items.map((item) => (item.id === run.id ? run : item))
          : [run, ...items],
      };
    }),
  );

  const forget = useMemoizedFn((id: string) =>
    mutate((current) => current && { items: current.items.filter((item) => item.id !== id) }),
  );

  return { runs: data?.items, loading, upsert, forget };
};
