import { createZodDto } from 'nestjs-zod';
import { generationInputParamSchema } from '~/modules/generations/domain/types/generation-input-param.type';

export class GenerationInputParamDto extends createZodDto(generationInputParamSchema) {}
