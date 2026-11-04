import { createZodDto } from 'nestjs-zod';
import { generationResultParamSchema } from '~/modules/generations/domain/types/generation-result-param.type';

export class GenerationResultParamDto extends createZodDto(generationResultParamSchema) {}
