import type { LogEntryType, LogsQueryType } from 'types/logs';

export const LOG_STORE_PORT = Symbol('ILogStorePort');

export type NewLogEntryType = Omit<LogEntryType, 'id'>;

export interface LogsSliceType {
  items: LogEntryType[];
  /** Сколько всего записей под фильтрами — для пагинации */
  total: number;
}

/** Журнал событий. Сейчас — таблица SQLite. */
export interface ILogStorePort {
  save(entry: NewLogEntryType): Promise<void>;
  /** Страница записей с фильтрами и сортировкой по времени. */
  findPage(query: LogsQueryType): Promise<LogsSliceType>;
  /** Удаляет записи старше даты и возвращает их количество. */
  deleteOlderThan(date: Date): Promise<number>;
}
