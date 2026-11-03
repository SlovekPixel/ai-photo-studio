import { createZodDto } from 'nestjs-zod';
import { funnelGenerationSchema } from 'types/generations/schemas';

export class FunnelGenerationDto extends createZodDto(funnelGenerationSchema) {}
