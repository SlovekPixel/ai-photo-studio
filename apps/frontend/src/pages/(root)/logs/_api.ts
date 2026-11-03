import type { LogsPageType, LogsQueryType } from 'types/logs';
import { api } from '~/apiInstance';

export const getLogs = async (query: LogsQueryType) =>
  api.get('logs', { searchParams: query }).json<LogsPageType>();
