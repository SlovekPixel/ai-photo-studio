import { useRequest } from 'ahooks';
import { useState } from 'react';
import type { SortOrderType } from 'types/common';
import type { LogsQueryType } from 'types/logs';
import { getLogs } from '../_api';
import { PAGE_SIZE_OPTIONS } from '../_constants';

export type LogsFiltersType = Pick<LogsQueryType, 'search' | 'from' | 'to' | 'level'>;

const INITIAL_QUERY: LogsQueryType = { page: 1, pageSize: PAGE_SIZE_OPTIONS[0]!, sort: 'desc' };

/** Журнал постранично: состояние запроса (страница, сортировка, фильтры) и загрузка. */
export const useLogs = () => {
  const [query, setQuery] = useState<LogsQueryType>(INITIAL_QUERY);

  const { data, loading, refresh } = useRequest(() => getLogs(query), {
    refreshDeps: [query],
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  // новый фильтр или сортировка меняют набор записей — листать его нужно с начала
  const changeFilters = (filters: Partial<LogsFiltersType>) =>
    setQuery((previous) => ({ ...previous, ...filters, page: 1 }));

  const changeSort = (sort: SortOrderType) =>
    setQuery((previous) => ({ ...previous, sort, page: 1 }));

  const changePage = (page: number, pageSize: number) =>
    setQuery((previous) => ({
      ...previous,
      pageSize,
      page: pageSize === previous.pageSize ? page : 1,
    }));

  return {
    query,
    logs: data?.items ?? [],
    total: data?.total ?? 0,
    loading,
    refresh,
    changeFilters,
    changeSort,
    changePage,
  };
};
