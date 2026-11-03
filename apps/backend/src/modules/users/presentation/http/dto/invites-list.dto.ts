import { createZodDto } from 'nestjs-zod';
import { invitesListSchema } from 'types/users/schemas';

export class InvitesListDto extends createZodDto(invitesListSchema) {}
