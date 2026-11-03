import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1).meta({ title: 'Номер страницы, с 1' }),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .meta({ title: 'Записей на странице' }),
});

export const sortOrderSchema = z.enum(['asc', 'desc']);

/** Страница списка: записи + сколько их всего под текущими фильтрами. */
export const createPageSchema = <T extends z.ZodType>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    total: z.number().int().meta({ title: 'Всего записей под фильтрами' }),
    page: z.number().int(),
    pageSize: z.number().int(),
  });
