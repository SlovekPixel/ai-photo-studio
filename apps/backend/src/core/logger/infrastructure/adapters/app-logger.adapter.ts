import { inspect } from 'node:util';
import { ConsoleLogger, Inject, Injectable, type LogLevel } from '@nestjs/common';
import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { LOG_STORE_PORT, type ILogStorePort } from '~/core/logger/application/ports/log-store.port';
import type { ILoggerPort } from '~/core/logger/application/ports/logger.port';
import { isLogMeta, type LogMetaType } from '~/core/logger/domain/types/log-meta.type';

const LEVELS_BY_PRIORITY: LogLevel[] = ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'];

// В журнал всегда попадают проблемы; остальное — только события с HTTP-контекстом (meta)
const ALWAYS_PERSISTED: ReadonlySet<LogLevel> = new Set(['fatal', 'error', 'warn']);

const toConsoleLevels = (minLevel: ConfigSchemaType['LOG_LEVEL']): LogLevel[] =>
  minLevel === 'silent'
    ? []
    : LEVELS_BY_PRIORITY.slice(0, LEVELS_BY_PRIORITY.indexOf(minLevel) + 1);

const stringify = (value: unknown): string => (typeof value === 'string' ? value : inspect(value));

const withMetaSummary = (message: unknown, meta: LogMetaType | undefined): unknown => {
  if (!meta) return message;

  const parts = [stringify(message)];
  if (meta.ip) parts.push(`ip=${meta.ip}`);
  if (meta.comment) parts.push(`— ${meta.comment}`);

  return parts.join(' ');
};

/**
 * Nest ConsoleLogger (текст в dev, JSON в prod) + журнал в БД.
 * Параметры разбираются по конвенции Nest: последний строковый — контекст,
 * для error первый строковый — stack; объект с полями LogMetaType — HTTP-контекст события.
 */
@Injectable()
export class AppLoggerAdapter extends ConsoleLogger implements ILoggerPort {
  constructor(
    @Inject(LOG_STORE_PORT)
    private readonly store: ILogStorePort,
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    super({ json: import.meta.env.PROD, logLevels: toConsoleLevels(config.get('LOG_LEVEL')) });
  }

  override log(message: unknown, ...params: unknown[]): void {
    this.write('log', message, params, (...args) => super.log(...args));
  }

  override warn(message: unknown, ...params: unknown[]): void {
    this.write('warn', message, params, (...args) => super.warn(...args));
  }

  override error(message: unknown, ...params: unknown[]): void {
    this.write('error', message, params, (...args) => super.error(...args));
  }

  override fatal(message: unknown, ...params: unknown[]): void {
    this.write('fatal', message, params, (...args) => super.fatal(...args));
  }

  override debug(message: unknown, ...params: unknown[]): void {
    this.write('debug', message, params, (...args) => super.debug(...args));
  }

  override verbose(message: unknown, ...params: unknown[]): void {
    this.write('verbose', message, params, (...args) => super.verbose(...args));
  }

  private write(
    level: LogLevel,
    message: unknown,
    params: unknown[],
    print: (message: unknown, ...params: unknown[]) => void,
  ): void {
    const meta = params.find(isLogMeta);
    const rest = meta ? params.filter((param) => param !== meta) : params;

    print(withMetaSummary(message, meta), ...rest);

    if (meta || ALWAYS_PERSISTED.has(level)) this.persist(level, message, rest, meta);
  }

  private persist(level: LogLevel, message: unknown, rest: unknown[], meta?: LogMetaType): void {
    const last = rest.at(-1);
    const context = typeof last === 'string' ? last : this.context;
    const stack =
      level === 'error' && typeof rest[0] === 'string' && rest.length > 1 ? rest[0] : undefined;

    this.store
      .save({
        timestamp: new Date().toISOString(),
        level,
        context,
        message: stringify(message),
        ...meta,
        comment: meta?.comment ?? stack,
      })
      // не через this.error: ошибка записи в журнал не должна снова идти в журнал
      .catch((error: unknown) => console.error('Не удалось записать событие в журнал', error));
  }
}
