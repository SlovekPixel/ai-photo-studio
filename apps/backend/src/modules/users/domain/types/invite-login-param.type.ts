import { USER_LOGIN_MAX_LENGTH } from 'constants/users';
import { z } from 'zod';

export const inviteLoginParamSchema = z.object({
  login: z
    .string()
    .min(1)
    .max(USER_LOGIN_MAX_LENGTH)
    .meta({ title: 'Ник, на который выдана ссылка' }),
});

export type InviteLoginParamType = z.infer<typeof inviteLoginParamSchema>;
