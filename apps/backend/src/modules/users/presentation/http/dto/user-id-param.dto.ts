import { createZodDto } from 'nestjs-zod';
import { userIdParamSchema } from '~/modules/users/domain/types/user-id-param.type';

export class UserIdParamDto extends createZodDto(userIdParamSchema) {}
