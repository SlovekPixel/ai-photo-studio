import { createZodDto } from 'nestjs-zod';
import { generationJobsPageSchema } from 'types/generations/schemas';

export class GenerationJobsPageDto extends createZodDto(generationJobsPageSchema) {}
