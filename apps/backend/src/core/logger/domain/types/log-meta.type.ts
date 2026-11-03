import type { LogEntryType } from 'types/logs';

/**
 * HTTP-контекст события. Передаётся вторым аргументом в обычный Nest Logger:
 * `this.logger.warn('IP заблокирован', { ip, comment })` — и событие попадает в журнал.
 */
export type LogMetaType = Partial<
  Pick<LogEntryType, 'method' | 'path' | 'statusCode' | 'ip' | 'comment' | 'durationMs'>
>;

const LOG_META_KEYS: ReadonlySet<string> = new Set<keyof LogMetaType>([
  'method',
  'path',
  'statusCode',
  'ip',
  'comment',
  'durationMs',
]);

export const isLogMeta = (value: unknown): value is LogMetaType =>
  typeof value === 'object' &&
  value !== null &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length > 0 &&
  Object.keys(value).every((key) => LOG_META_KEYS.has(key));
