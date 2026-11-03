import { createZodDto } from 'nestjs-zod';
import { generationJobIdParamSchema } from '~/modules/generations/domain/types/generation-job-id-param.type';

export class GenerationJobIdParamDto extends createZodDto(generationJobIdParamSchema) {}
