import { useRequest } from 'ahooks';
import { useState } from 'react';
import type { GenerationJobsQueryType } from 'types/generations';
import { getGenerationJobs } from '../../_api';
import { HISTORY_PAGE_SIZE_OPTIONS } from '../_constants';

export type HistoryFiltersType = Pick<GenerationJobsQueryType, 'workflow' | 'status' | 'mine'>;

const INITIAL_QUERY: GenerationJobsQueryType = {
  page: 1,
  pageSize: HISTORY_PAGE_SIZE_OPTIONS[0]!,
  excludeWorkflow: 'seedvr2-upscale',
};

/** История генераций постранично: состояние запроса (страница, фильтры) и загрузка. */
export const useGenerationsHistory = () => {
  const [query, setQuery] = useState<GenerationJobsQueryType>(INITIAL_QUERY);

  const { data, loading, refresh } = useRequest(() => getGenerationJobs(query), {
    refreshDeps: [query],
    // идущие генерации меняются — вернулись на вкладку, видим свежее
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  // новый фильтр меняет набор записей — листать его нужно с начала
  const changeFilters = (filters: Partial<HistoryFiltersType>) =>
    setQuery((previous) => ({ ...previous, ...filters, page: 1 }));

  const changePage = (page: number, pageSize: number) =>
    setQuery((previous) => ({
      ...previous,
      pageSize,
      page: pageSize === previous.pageSize ? page : 1,
    }));

  return {
    query,
    jobs: data?.items ?? [],
    total: data?.total ?? 0,
    loading,
    refresh,
    changeFilters,
    changePage,
  };
};
