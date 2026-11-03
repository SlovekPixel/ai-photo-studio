import { createZodDto } from 'nestjs-zod';
import { generationJobsQuerySchema } from 'types/generations/schemas';

export class GenerationJobsQueryDto extends createZodDto(generationJobsQuerySchema) {}
