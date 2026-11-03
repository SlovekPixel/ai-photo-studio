import { createZodDto } from 'nestjs-zod';
import { generationsStatusSchema } from 'types/generations/schemas';

export class GenerationsStatusDto extends createZodDto(generationsStatusSchema) {}
