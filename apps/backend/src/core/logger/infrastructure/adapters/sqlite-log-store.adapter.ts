import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import type { SortOrderType } from 'types/common';
import type { LogEntryType, LogsQueryType } from 'types/logs';
import { logLevelSchema } from 'types/logs/schemas';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  ILogStorePort,
  LogsSliceType,
  NewLogEntryType,
} from '~/core/logger/application/ports/log-store.port';

const logRowSchema = z.object({
  id: z.number(),
  created_at: z.number(),
  level: logLevelSchema,
  context: z.string().nullable(),
  message: z.string(),
  method: z.string().nullable(),
  path: z.string().nullable(),
  status_code: z.number().nullable(),
  ip: z.string().nullable(),
  comment: z.string().nullable(),
  duration_ms: z.number().nullable(),
});

const countRowSchema = z.object({ total: z.number() });

const toLogEntry = (row: unknown): LogEntryType => {
  const log = logRowSchema.parse(row);

  return {
    id: log.id,
    timestamp: new Date(log.created_at).toISOString(),
    level: log.level,
    context: log.context ?? undefined,
    message: log.message,
    method: log.method ?? undefined,
    path: log.path ?? undefined,
    statusCode: log.status_code ?? undefined,
    ip: log.ip ?? undefined,
    comment: log.comment ?? undefined,
    durationMs: log.duration_ms ?? undefined,
  };
};

// Каждый фильтр отключается, если параметр NULL. Поиск — подстрока без учёта регистра
// по всем текстовым полям записи (unicode_lower регистрирует SqliteDatabase).
const WHERE_FILTERS = `
  WHERE (:from IS NULL OR created_at >= :from)
    AND (:to IS NULL OR created_at <= :to)
    AND (:level IS NULL OR level = :level)
    AND (:ip IS NULL OR ip = :ip)
    AND (:search IS NULL OR instr(
      unicode_lower(concat_ws(' ', message, method, path, status_code, ip, comment, context)),
      unicode_lower(:search)
    ) > 0)
`;

const selectPageSql = (order: 'ASC' | 'DESC') => `
  SELECT * FROM logs
  ${WHERE_FILTERS}
  ORDER BY created_at ${order}, id ${order}
  LIMIT :limit OFFSET :offset
`;

@Injectable()
export class SqliteLogStoreAdapter implements ILogStorePort {
  private readonly insertStatement: StatementSync;
  private readonly selectPageStatements: Record<SortOrderType, StatementSync>;
  private readonly countStatement: StatementSync;
  private readonly deleteOlderThanStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.insertStatement = database.prepare(`
      INSERT INTO logs (created_at, level, context, message, method, path, status_code, ip, comment, duration_ms)
      VALUES (:createdAt, :level, :context, :message, :method, :path, :statusCode, :ip, :comment, :durationMs)
    `);
    // направление сортировки нельзя передать параметром — по запросу на каждое
    this.selectPageStatements = {
      asc: database.prepare(selectPageSql('ASC')),
      desc: database.prepare(selectPageSql('DESC')),
    };
    this.countStatement = database.prepare(`SELECT count(*) AS total FROM logs ${WHERE_FILTERS}`);
    this.deleteOlderThanStatement = database.prepare('DELETE FROM logs WHERE created_at < :before');
  }

  async save(entry: NewLogEntryType): Promise<void> {
    // при остановке приложения последние сообщения приходят уже после закрытия БД
    if (!this.database.isOpen) return;

    this.insertStatement.run({
      createdAt: Date.parse(entry.timestamp),
      level: entry.level,
      context: entry.context ?? null,
      message: entry.message,
      method: entry.method ?? null,
      path: entry.path ?? null,
      statusCode: entry.statusCode ?? null,
      ip: entry.ip ?? null,
      comment: entry.comment ?? null,
      durationMs: entry.durationMs ?? null,
    });
  }

  async findPage({
    page,
    pageSize,
    sort,
    search,
    from,
    to,
    level,
    ip,
  }: LogsQueryType): Promise<LogsSliceType> {
    const filters = {
      from: from ? Date.parse(from) : null,
      to: to ? Date.parse(to) : null,
      level: level ?? null,
      ip: ip ?? null,
      search: search ?? null,
    };

    const items = this.selectPageStatements[sort]
      .all({ ...filters, limit: pageSize, offset: (page - 1) * pageSize })
      .map(toLogEntry);
    const { total } = countRowSchema.parse(this.countStatement.get(filters));

    return { items, total };
  }

  async deleteOlderThan(date: Date): Promise<number> {
    const { changes } = this.deleteOlderThanStatement.run({ before: date.getTime() });
    const removed = Number(changes);

    if (removed > 0) this.database.vacuum();

    return removed;
  }
}
