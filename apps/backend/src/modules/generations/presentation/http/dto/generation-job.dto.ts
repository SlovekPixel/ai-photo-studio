import { createZodDto } from 'nestjs-zod';
import { generationJobSchema } from 'types/generations/schemas';

export class GenerationJobDto extends createZodDto(generationJobSchema) {}
