import { INTEGRATIONS } from 'constants/settings';
import { z } from 'zod';

export const integrationParamSchema = z.object({
  name: z.enum(INTEGRATIONS, { error: 'Неизвестный сервис' }).meta({
    title: 'Сервис',
    description: 'comfyui — ключ comfy.org, yandex-disk — токен Яндекс Диска',
  }),
});

export type IntegrationParamType = z.infer<typeof integrationParamSchema>;
