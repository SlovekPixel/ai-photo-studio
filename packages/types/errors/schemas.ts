import { z } from 'zod';

/** Единый формат ошибки, который бэк отдаёт на любой неуспешный запрос. */
export const errorResponseSchema = z.object({
  statusCode: z.number().int().meta({ title: 'HTTP-статус', example: 401 }),
  timestamp: z.iso.datetime().meta({ title: 'Время ошибки', example: '2026-10-25T12:00:00.000Z' }),
  path: z.string().meta({ title: 'Путь запроса', example: '/api/auth/login' }),
  message: z
    .string()
    .meta({ title: 'Сообщение для пользователя', example: 'Неверный логин или пароль' }),
  details: z.string().optional().meta({ title: 'Технические подробности' }),
});
