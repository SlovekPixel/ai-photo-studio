import { createZodDto } from 'nestjs-zod';
import { rerunTaskSchema } from 'types/generations/schemas';

export class RerunTaskDto extends createZodDto(rerunTaskSchema) {}
