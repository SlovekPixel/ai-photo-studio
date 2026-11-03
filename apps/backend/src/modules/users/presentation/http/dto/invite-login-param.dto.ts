import { createZodDto } from 'nestjs-zod';
import { inviteLoginParamSchema } from '~/modules/users/domain/types/invite-login-param.type';

export class InviteLoginParamDto extends createZodDto(inviteLoginParamSchema) {}
