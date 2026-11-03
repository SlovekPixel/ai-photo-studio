import { createZodDto } from 'nestjs-zod';
import { usersListSchema } from 'types/users/schemas';

export class UsersListDto extends createZodDto(usersListSchema) {}
