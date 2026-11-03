import { z } from 'zod';

export const generationJobIdParamSchema = z.object({
  id: z.uuid('Некорректный ID генерации').meta({ title: 'ID генерации' }),
});

export type GenerationJobIdParamType = z.infer<typeof generationJobIdParamSchema>;
