import {
  INTEGRATION_KEY_MAX_LENGTH,
  INTEGRATION_KEY_PATTERN,
  INTEGRATIONS,
} from 'constants/settings';
import { z } from 'zod';

export const integrationNameSchema = z.enum(INTEGRATIONS).meta({
  title: 'Сервис',
  description:
    'comfyui — ключ comfy.org для генераций, yandex-disk — токен Яндекс Диска для выгрузки',
});

export const integrationSchema = z.object({
  name: integrationNameSchema,
  configured: z.boolean().meta({
    title: 'Задан ли ключ',
    description: 'Сам ключ хранится только на сервере и наружу не отдаётся',
  }),
  updatedAt: z.iso.datetime().nullable().meta({ title: 'Когда ключ задали или удалили' }),
  updatedBy: z.string().nullable().meta({
    title: 'Кто задал или удалил',
    description: '«.env» — ключ перенесён из переменных окружения при первом запуске',
  }),
});

export const integrationsListSchema = z.object({ items: z.array(integrationSchema) });

export const saveIntegrationKeySchema = z.object({
  value: z
    .string()
    .trim()
    .min(1, 'Введите ключ')
    .max(INTEGRATION_KEY_MAX_LENGTH, `Ключ — не длиннее ${INTEGRATION_KEY_MAX_LENGTH} символов`)
    // ключ уходит в HTTP-заголовке, а там допустимы только латиница, цифры и знаки
    .regex(INTEGRATION_KEY_PATTERN, 'Ключ — латиница, цифры и знаки, без пробелов')
    .meta({
      title: 'Ключ',
      description: 'Проверяется в самом сервисе: не принят — не сохраняется, прежний остаётся',
    }),
});

export const ADMIN_PASSWORD_HINT =
  'От 15 до 128 символов без пробелов. Разрешены латинские буквы, цифры и спецсимволы. Нужны хотя бы одна буква и одна цифра.';

const newAdminPasswordSchema = z
  .string()
  .min(15, ADMIN_PASSWORD_HINT)
  .max(128, ADMIN_PASSWORD_HINT)
  // Печатные ASCII-символы без пробела и управляющих символов.
  .refine((value) => !/[^!-~]/.test(value), {
    message: 'Используйте только латинские буквы, цифры и спецсимволы без пробелов',
  })
  .regex(/[A-Za-z]/, ADMIN_PASSWORD_HINT)
  .regex(/[0-9]/, ADMIN_PASSWORD_HINT);

export const changeAdminPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Введите текущий пароль').max(128),
    newPassword: newAdminPasswordSchema,
    confirmPassword: z.string().min(1, 'Повторите новый пароль').max(128),
  })
  .refine(({ newPassword, confirmPassword }) => newPassword === confirmPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

const s3EndpointSchema = z
  .string()
  .trim()
  .max(2048)
  .pipe(
    z
      .url({ protocol: /^https?$/ })
      .refine((value) => {
        const url = new URL(value);
        return !url.username && !url.password && !url.search && !url.hash;
      }, 'Укажите URL S3 API без логина, пароля и параметров')
      .transform((value) => new URL(value).href.replace(/\/+$/, '')),
  );

export const saveS3SettingsSchema = z.object({
  endpoint: s3EndpointSchema,
  region: z
    .string()
    .trim()
    .min(1, 'Введите регион')
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/, 'Некорректный регион'),
  bucket: z
    .string()
    .trim()
    .min(1, 'Введите имя бакета')
    .max(255)
    .regex(/^[A-Za-z0-9._-]+$/, 'Введите имя бакета без пути'),
  accessKeyId: z.string().trim().min(1, 'Введите Access Key ID').max(256),
  secretAccessKey: z.string().trim().min(1, 'Введите Secret Access Key').max(2048),
});

export const s3SettingsSchema = saveS3SettingsSchema
  .pick({ endpoint: true, region: true, bucket: true })
  .extend({
    // У новой установки бакет появится только после первого успешного сохранения.
    bucket: z.literal('').or(saveS3SettingsSchema.shape.bucket),
    configured: z.boolean(),
  });
