import { createZodDto } from 'nestjs-zod';
import { rerunTasksSchema } from 'types/generations/schemas';

export class RerunTasksDto extends createZodDto(rerunTasksSchema) {}
