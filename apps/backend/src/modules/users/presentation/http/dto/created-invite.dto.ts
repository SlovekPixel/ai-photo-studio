import { createZodDto } from 'nestjs-zod';
import { createdInviteSchema } from 'types/users/schemas';

export class CreatedInviteDto extends createZodDto(createdInviteSchema) {}
