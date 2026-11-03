import { createZodDto } from 'nestjs-zod';
import { authSessionSchema } from 'types/auth/schemas';

export class AuthSessionDto extends createZodDto(authSessionSchema) {}
