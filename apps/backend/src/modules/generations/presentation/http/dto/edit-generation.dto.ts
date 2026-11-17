import { createZodDto } from 'nestjs-zod';
import { editGenerationSchema } from 'types/generations/schemas';

export class EditGenerationDto extends createZodDto(editGenerationSchema) {}
