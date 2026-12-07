import {
  type ConfigSchemaType,
  DEV_SETTINGS_ENCRYPTION_KEY,
} from '~/core/config/domain/schemas/config.schema';

export const MIN_PRODUCTION_ADMIN_PASSWORD_LENGTH = 12;

// эти адреса не выходят за пределы машины — для них и http безопасен (локальные стенды, смоук-тесты)
const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/** https или адрес этой же машины: ключи и файлы не идут открытым текстом по сети. */
export const isSafeTransport = (url: string): boolean => {
  const { protocol, hostname } = new URL(url);

  return protocol === 'https:' || (protocol === 'http:' && LOOPBACK_HOSTNAMES.has(hostname));
};

/**
 * Настройки, с которыми production запускать нельзя. Пустой список — всё в порядке.
 * Дефолт admin/admin удобен в разработке, но в production это открытая дверь.
 */
export const findProductionConfigProblems = ({
  ADMIN_LOGIN,
  ADMIN_PASSWORD,
  COMFYUI_CLOUD_BASE_URL,
  STORAGE_S3_ENDPOINT,
  YANDEX_DISK_BASE_URL,
  SETTINGS_ENCRYPTION_KEY,
}: ConfigSchemaType): string[] => [
  ...(ADMIN_PASSWORD.length < MIN_PRODUCTION_ADMIN_PASSWORD_LENGTH
    ? [
        `ADMIN_PASSWORD: задайте пароль администратора не короче ${MIN_PRODUCTION_ADMIN_PASSWORD_LENGTH} символов`,
      ]
    : []),
  ...(ADMIN_PASSWORD === ADMIN_LOGIN
    ? ['ADMIN_PASSWORD: пароль администратора не должен совпадать с ADMIN_LOGIN']
    : []),
  ...(SETTINGS_ENCRYPTION_KEY === DEV_SETTINGS_ENCRYPTION_KEY
    ? [
        'SETTINGS_ENCRYPTION_KEY: задайте свой ключ шифрования ключей из «Настроек» (openssl rand -base64 48)',
      ]
    : []),
  ...(isSafeTransport(COMFYUI_CLOUD_BASE_URL)
    ? []
    : ['COMFYUI_CLOUD_BASE_URL: только https — с каждым запросом уходит ключ comfy.org']),
  ...(isSafeTransport(STORAGE_S3_ENDPOINT)
    ? []
    : ['STORAGE_S3_ENDPOINT: только https — через него идут все фото']),
  ...(isSafeTransport(YANDEX_DISK_BASE_URL)
    ? []
    : ['YANDEX_DISK_BASE_URL: только https — с каждым запросом уходит токен Яндекс Диска']),
];
