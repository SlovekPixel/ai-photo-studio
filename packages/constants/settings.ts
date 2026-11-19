/**
 * Внешние сервисы, ключи к которым администратор задаёт в «Настройках»: comfyui — ключ comfy.org
 * для генераций, yandex-disk — OAuth-токен Яндекс Диска для выгрузки результатов.
 */
export const INTEGRATIONS = ['comfyui', 'yandex-disk'] as const;

export type IntegrationName = (typeof INTEGRATIONS)[number];

export const INTEGRATION_TITLES: Record<IntegrationName, string> = {
  comfyui: 'Ключ ComfyUI',
  'yandex-disk': 'Токен Яндекс Диска',
};

/**
 * Ключ уходит в HTTP-заголовке, а там допустимы только печатные символы ASCII: от «!» до «~» —
 * латиница, цифры и знаки, без пробелов и кириллицы.
 */
export const INTEGRATION_KEY_PATTERN = /^[!-~]+$/;
/** Ключи сервисов — несколько десятков символов; предел с запасом на другие форматы. */
export const INTEGRATION_KEY_MAX_LENGTH = 1000;
