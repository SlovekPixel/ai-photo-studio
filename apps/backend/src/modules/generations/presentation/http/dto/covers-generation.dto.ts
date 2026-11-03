import { createZodDto } from 'nestjs-zod';
import { coversGenerationSchema } from 'types/generations/schemas';

export class CoversGenerationDto extends createZodDto(coversGenerationSchema) {}
