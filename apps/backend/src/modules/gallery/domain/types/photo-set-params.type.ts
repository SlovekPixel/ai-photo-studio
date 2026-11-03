import { z } from 'zod';

export const photoSetIdParamSchema = z.object({
  id: z.uuid('Некорректный ID набора').meta({ title: 'ID набора' }),
});

export const photoParamSchema = photoSetIdParamSchema.extend({
  photoId: z.uuid('Некорректный ID фото').meta({ title: 'ID фото' }),
});

export const resultRunParamSchema = photoSetIdParamSchema.extend({
  runId: z.uuid('Некорректный ID генерации').meta({ title: 'ID генерации' }),
});

export const resultFileParamSchema = resultRunParamSchema.extend({
  fileId: z.uuid('Некорректный ID результата').meta({ title: 'ID результата' }),
});

export const resultRunArchiveQuerySchema = z.object({
  ticket: z
    .string()
    .min(1, 'Нет пропуска на скачивание')
    .max(128)
    .meta({ title: 'Пропуск на скачивание', description: 'Из POST …/archive-ticket' }),
});

export type PhotoSetIdParamType = z.infer<typeof photoSetIdParamSchema>;
export type PhotoParamType = z.infer<typeof photoParamSchema>;
export type ResultRunParamType = z.infer<typeof resultRunParamSchema>;
export type ResultFileParamType = z.infer<typeof resultFileParamSchema>;
export type ResultRunArchiveQueryType = z.infer<typeof resultRunArchiveQuerySchema>;
