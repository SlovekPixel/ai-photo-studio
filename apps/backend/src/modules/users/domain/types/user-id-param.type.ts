import { z } from 'zod';

export const userIdParamSchema = z.object({
  id: z.uuid('Некорректный ID пользователя').meta({ title: 'ID пользователя' }),
});

export type UserIdParamType = z.infer<typeof userIdParamSchema>;
