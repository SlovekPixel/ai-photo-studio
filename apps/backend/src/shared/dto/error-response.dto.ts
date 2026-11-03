import { createZodDto } from 'nestjs-zod';
import { errorResponseSchema } from 'types/errors/schemas';

export class ErrorResponseDto extends createZodDto(errorResponseSchema) {}
