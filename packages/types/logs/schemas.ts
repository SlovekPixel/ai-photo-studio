import { z } from 'zod';
import { createPageSchema, paginationQuerySchema, sortOrderSchema } from '../common/schemas';

/** Уровни логирования Nest — от самого важного к самому подробному. */
export const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'log', 'debug', 'verbose']);

export const logEntrySchema = z.object({
  id: z.number().int().meta({ title: 'ID записи', example: 42 }),
  timestamp: z.iso.datetime().meta({ title: 'Время', example: '2026-10-25T12:00:00.000Z' }),
  level: logLevelSchema.meta({ title: 'Уровень', example: 'warn' }),
  context: z.string().optional().meta({ title: 'Источник', example: 'HTTP' }),
  message: z.string().meta({ title: 'Событие', example: 'POST /api/auth/login 401 3ms' }),
  method: z.string().optional().meta({ title: 'HTTP-метод', example: 'POST' }),
  path: z.string().optional().meta({ title: 'Путь запроса', example: '/api/auth/login' }),
  statusCode: z.number().int().optional().meta({ title: 'HTTP-статус', example: 401 }),
  ip: z.string().optional().meta({ title: 'IP клиента', example: '127.0.0.1' }),
  comment: z
    .string()
    .optional()
    .meta({ title: 'Комментарий', example: 'Неверный логин или пароль: неудачная попытка 1 из 3' }),
  durationMs: z.number().int().optional().meta({ title: 'Длительность, мс', example: 3 }),
});

export const logsQuerySchema = paginationQuerySchema
  .extend({
    sort: sortOrderSchema.default('desc').meta({ title: 'Сортировка по времени' }),
    search: z.string().trim().min(1).max(200).optional().meta({
      title: 'Поиск по подстроке',
      description:
        'Без учёта регистра по событию, пути, комментарию, IP, источнику, методу и статусу',
    }),
    from: z.iso.datetime().optional().meta({ title: 'С (включительно)' }),
    to: z.iso.datetime().optional().meta({ title: 'До (включительно)' }),
    level: logLevelSchema.optional().meta({ title: 'Только этот уровень' }),
    ip: z.string().trim().min(1).optional().meta({ title: 'Только записи с этого IP' }),
  })
  .refine(({ from, to }) => !from || !to || Date.parse(from) <= Date.parse(to), {
    message: 'Дата «С» должна быть не позже даты «До»',
    path: ['to'],
  });

export const logsPageSchema = createPageSchema(logEntrySchema);
