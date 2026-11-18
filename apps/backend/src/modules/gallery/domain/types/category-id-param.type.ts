import { z } from 'zod';

export const categoryIdParamSchema = z.object({
  id: z.uuid('Некорректный ID подкатегории').meta({ title: 'ID подкатегории' }),
});

export type CategoryIdParamType = z.infer<typeof categoryIdParamSchema>;
