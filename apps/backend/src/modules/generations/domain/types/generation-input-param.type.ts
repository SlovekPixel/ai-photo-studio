import { generationInputFieldSchema } from 'types/generations/schemas';
import { type z } from 'zod';
import { generationJobIdParamSchema } from '~/modules/generations/domain/types/generation-job-id-param.type';

export const generationInputParamSchema = generationJobIdParamSchema.extend({
  field: generationInputFieldSchema,
});

export type GenerationInputParamType = z.infer<typeof generationInputParamSchema>;
