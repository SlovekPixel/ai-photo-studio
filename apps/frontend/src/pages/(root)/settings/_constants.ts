import type { FormRule } from 'antd';
import {
  INTEGRATION_KEY_MAX_LENGTH,
  INTEGRATION_KEY_PATTERN,
  type IntegrationName,
} from 'constants/settings';

export const DATE_TIME_FORMAT = 'DD.MM.YYYY HH:mm';

/** Что делает сервис на сайте — так подписаны карточки. */
export const INTEGRATION_SERVICES: Record<IntegrationName, string> = {
  comfyui: 'ComfyUI',
  'yandex-disk': 'Яндекс Диск',
};

/** Что перестанет работать без ключа — в подтверждении удаления. */
export const INTEGRATION_DELETE_WARNINGS: Record<IntegrationName, string> = {
  comfyui: 'Генерация станет недоступна всем',
  'yandex-disk': 'Выгрузка на Яндекс Диск станет недоступна всем',
};

// Те же правила и тексты, что у бэкенда (packages/types/settings): ошибку видно до отправки,
// а бэкенд всё равно перепроверяет и ещё спрашивает сам сервис.
export const KEY_RULES: FormRule[] = [
  { required: true, whitespace: true, message: 'Введите ключ' },
  {
    validator: async (_, value: string | undefined) => {
      const key = value?.trim();
      if (!key) return;

      if (key.length > INTEGRATION_KEY_MAX_LENGTH)
        throw new Error(`Ключ — не длиннее ${INTEGRATION_KEY_MAX_LENGTH} символов`);
      if (!INTEGRATION_KEY_PATTERN.test(key))
        throw new Error('Ключ — латиница, цифры и знаки, без пробелов');
    },
  },
];
