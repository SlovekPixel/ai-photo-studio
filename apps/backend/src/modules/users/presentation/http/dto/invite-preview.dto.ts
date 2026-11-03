import { createZodDto } from 'nestjs-zod';
import { invitePreviewSchema } from 'types/users/schemas';

export class InvitePreviewDto extends createZodDto(invitePreviewSchema) {}
