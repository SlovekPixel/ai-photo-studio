import { z } from 'zod';
import { generationJobIdParamSchema } from '~/modules/generations/domain/types/generation-job-id-param.type';

export const generationResultParamSchema = generationJobIdParamSchema.extend({
  fileId: z.uuid('Некорректный ID результата').meta({ title: 'ID результата' }),
});

export type GenerationResultParamType = z.infer<typeof generationResultParamSchema>;
