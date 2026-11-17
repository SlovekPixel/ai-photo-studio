import { z } from 'zod';
import { generationJobIdParamSchema } from '~/modules/generations/domain/types/generation-job-id-param.type';

export const generationItemParamSchema = generationJobIdParamSchema.extend({
  index: z.coerce
    .number('Некорректный номер задачи')
    .int('Некорректный номер задачи')
    .min(0, 'Некорректный номер задачи')
    .meta({ title: 'Номер задачи в генерации, с 0', example: 0 }),
});

export type GenerationItemParamType = z.infer<typeof generationItemParamSchema>;
