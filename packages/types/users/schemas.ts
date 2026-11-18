import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESERVED_LOGINS,
  USER_DESCRIPTION_MAX_LENGTH,
  USER_LOGIN_MAX_LENGTH,
  USER_LOGIN_MIN_LENGTH,
  USER_LOGIN_PATTERN,
} from 'constants/users';
import { z } from 'zod';

/** Ник нового пользователя. Бэкенд дополнительно сверяет его с ником администратора из env. */
export const userLoginSchema = z
  .string()
  .trim()
  .min(USER_LOGIN_MIN_LENGTH, `Ник — не короче ${USER_LOGIN_MIN_LENGTH} символов`)
  .max(USER_LOGIN_MAX_LENGTH, `Ник — не длиннее ${USER_LOGIN_MAX_LENGTH} символов`)
  .regex(USER_LOGIN_PATTERN, 'Только латинские буквы, цифры, точка, дефис и подчёркивание')
  .refine((login) => !RESERVED_LOGINS.includes(login.toLowerCase()), 'Этот ник зарезервирован')
  .meta({ title: 'Ник', example: 'maria' });

export const userDescriptionSchema = z
  .string()
  .trim()
  .min(1, 'Введите описание')
  .max(USER_DESCRIPTION_MAX_LENGTH, `Описание — не длиннее ${USER_DESCRIPTION_MAX_LENGTH} символов`)
  .meta({ title: 'Описание', description: 'Кто этот человек', example: 'Мария, ретушёр' });

const loginField = z.string().meta({ title: 'Ник', example: 'maria' });
const descriptionField = z.string().meta({ title: 'Описание', example: 'Мария, ретушёр' });

export const userSchema = z.object({
  id: z.string().meta({
    title: 'ID пользователя',
    description: 'UUID учётной записи; у администратора — его ник: он живёт в env, а не в БД',
  }),
  login: loginField,
  description: descriptionField,
  isAdmin: z.boolean().meta({
    title: 'Администратор',
    description: 'Ник ADMIN_LOGIN из env: его не заблокировать и не удалить',
  }),
  createdAt: z.iso
    .datetime()
    .nullable()
    .meta({ title: 'Дата создания', description: 'null — у администратора: он не создаётся' }),
  lastLoginAt: z.iso
    .datetime()
    .nullable()
    .meta({ title: 'Последний вход', description: 'null — ещё не входил' }),
  disabledAt: z.iso
    .datetime()
    .nullable()
    .meta({ title: 'Заблокирован', description: 'Когда заблокирован; null — активен' }),
});

export const usersListSchema = z.object({ items: z.array(userSchema) });

export const createInviteSchema = z.object({
  login: userLoginSchema,
  description: userDescriptionSchema,
});

export const inviteSchema = z.object({
  login: loginField,
  description: descriptionField,
  createdAt: z.iso.datetime().meta({ title: 'Когда создана ссылка' }),
  expiresAt: z.iso.datetime().meta({ title: 'До какого момента действует ссылка' }),
});

export const invitesListSchema = z.object({ items: z.array(inviteSchema) });

export const createdInviteSchema = z.object({
  token: z.string().meta({
    title: 'Токен ссылки',
    description:
      'Ссылка для пользователя — /invite/<token>. Показывается один раз: хранится только хэш токена',
  }),
  invite: inviteSchema,
});

const inviteTokenField = z
  .string()
  .min(1, 'Нет токена ссылки')
  .max(128)
  .meta({ title: 'Токен ссылки' });

/** Токен — секрет, поэтому идёт в теле запроса, а не в URL: URL попадает в журнал. */
export const inviteTokenSchema = z.object({ token: inviteTokenField });

export const invitePreviewSchema = inviteSchema.pick({ login: true, expiresAt: true });

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Пароль — не короче ${PASSWORD_MIN_LENGTH} символов`)
  .max(PASSWORD_MAX_LENGTH, `Пароль — не длиннее ${PASSWORD_MAX_LENGTH} символов`)
  .meta({ title: 'Пароль' });

export const registrationSchema = z
  .object({
    token: inviteTokenField,
    password: passwordSchema,
    passwordConfirm: z.string().meta({ title: 'Повтор пароля' }),
  })
  .refine(({ password, passwordConfirm }) => password === passwordConfirm, {
    message: 'Пароли не совпадают',
    path: ['passwordConfirm'],
  });

export const registrationResultSchema = z.object({ login: loginField });
