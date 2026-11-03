import { createZodDto } from 'nestjs-zod';
import { loginSchema } from 'types/auth/schemas';

export class LoginDto extends createZodDto(loginSchema) {}
