import { createZodDto } from 'nestjs-zod';
import { createInviteSchema } from 'types/users/schemas';

export class CreateInviteDto extends createZodDto(createInviteSchema) {}
