import type { LogsPageType, LogsQueryType } from 'types/logs';

export interface ILogsControllerPort {
  getLogs(query: LogsQueryType): Promise<LogsPageType>;
}
