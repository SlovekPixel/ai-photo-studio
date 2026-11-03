import { createZodDto } from 'nestjs-zod';
import { userSchema } from 'types/users/schemas';

export class UserDto extends createZodDto(userSchema) {}
