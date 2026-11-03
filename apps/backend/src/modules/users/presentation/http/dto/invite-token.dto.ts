import { createZodDto } from 'nestjs-zod';
import { inviteTokenSchema } from 'types/users/schemas';

export class InviteTokenDto extends createZodDto(inviteTokenSchema) {}
