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
