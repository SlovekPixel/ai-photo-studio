import { z } from 'zod';

export const loginSchema = z.object({
  login: z
    .string()
    .trim()
    .min(1, 'Введите логин')
    .max(64)
    .meta({ title: 'Логин', example: 'admin' }),
  password: z
    .string()
    .min(1, 'Введите пароль')
    .max(128)
    .meta({ title: 'Пароль', example: 'admin' }),
});

export const authUserSchema = z.object({
  id: z.string().meta({ title: 'ID пользователя', example: 'admin' }),
  login: z.string().meta({ title: 'Логин', example: 'admin' }),
  isAdmin: z.boolean().meta({
    title: 'Администратор',
    description: 'Фронт по нему показывает админские разделы; бэк проверяет его в @IsAdmin()',
  }),
});

/** Ответ login/refresh. Refresh-токен сюда не входит — он живёт только в httpOnly cookie. */
export const authSessionSchema = z.object({
  accessToken: z.string().meta({
    title: 'Access JWT',
    description: 'Короткоживущий токен для заголовка Authorization: Bearer <token>',
  }),
  user: authUserSchema,
  sessionExpiresAt: z.iso.datetime().meta({
    title: 'Окончание сессии',
    description: 'В этот момент сессия закончится независимо от активности',
    example: '2026-10-26T06:00:00.000Z',
  }),
});
