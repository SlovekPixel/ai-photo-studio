import { createZodDto } from 'nestjs-zod';
import { resultRunDetailsSchema } from 'types/gallery/schemas';

export class ResultRunDetailsDto extends createZodDto(resultRunDetailsSchema) {}
