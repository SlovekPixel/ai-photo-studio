import { createZodDto } from 'nestjs-zod';
import { funnelAdaptiveGenerationSchema } from 'types/generations/schemas';

export class FunnelAdaptiveGenerationDto extends createZodDto(funnelAdaptiveGenerationSchema) {}
