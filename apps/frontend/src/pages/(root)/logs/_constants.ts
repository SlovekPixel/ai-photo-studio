import dayjs, { type Dayjs } from 'dayjs';
import type { LogLevelType } from 'types/logs';

export const DATE_TIME_FORMAT = 'DD.MM.YYYY HH:mm:ss';
export const PERIOD_FORMAT = 'DD.MM.YYYY HH:mm';

export const PAGE_SIZE_OPTIONS = [20, 50, 100];
export const SEARCH_DEBOUNCE_MS = 400;

export const LEVEL_COLORS: Record<LogLevelType, string> = {
  fatal: 'magenta',
  error: 'red',
  warn: 'orange',
  log: 'green',
  debug: 'blue',
  verbose: 'default',
};

export const LEVEL_OPTIONS = Object.keys(LEVEL_COLORS).map((level) => ({
  value: level as LogLevelType,
  label: level,
}));

export const getStatusColor = (statusCode: number): string => {
  if (statusCode >= 500) return 'red';
  if (statusCode >= 400) return 'orange';
  if (statusCode >= 300) return 'blue';

  return 'green';
};

// функции, а не значения: «последний час» считается в момент выбора, а не при загрузке страницы
export const PERIOD_PRESETS: { label: string; value: () => [Dayjs, Dayjs] }[] = [
  { label: 'Последний час', value: () => [dayjs().subtract(1, 'hour'), dayjs()] },
  { label: 'Сегодня', value: () => [dayjs().startOf('day'), dayjs()] },
  { label: 'Последние 36 часов', value: () => [dayjs().subtract(36, 'hour'), dayjs()] },
];
