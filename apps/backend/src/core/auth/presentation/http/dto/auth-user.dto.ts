import { createZodDto } from 'nestjs-zod';
import { authUserSchema } from 'types/auth/schemas';

export class AuthUserDto extends createZodDto(authUserSchema) {}
