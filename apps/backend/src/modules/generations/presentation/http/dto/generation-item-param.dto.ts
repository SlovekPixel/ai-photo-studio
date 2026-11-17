import { createZodDto } from 'nestjs-zod';
import { generationItemParamSchema } from '~/modules/generations/domain/types/generation-item-param.type';

export class GenerationItemParamDto extends createZodDto(generationItemParamSchema) {}
