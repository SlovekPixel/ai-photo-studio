import { describe, expect, it } from 'vitest';
import { findProductionConfigProblems } from '~/core/config/domain/rules/production-config.rule';
import { configSchema } from '~/core/config/domain/schemas/config.schema';
import { ZodValidatedConfigAdapter } from '~/core/config/infrastructure/adapters/zod-validated-config.adapter';

const STRONG_PASSWORD = 'correct-horse-battery';
const SETTINGS_KEY = 'f3Kx9q2Lm8Vb4Np7Rt1Wc6Yz0Hd5Gs3Jk8Qa2Ue7Io';
/** Всё, без чего production не стартует, задано. */
const SAFE = { ADMIN_PASSWORD: STRONG_PASSWORD, SETTINGS_ENCRYPTION_KEY: SETTINGS_KEY };

describe('production-config.rule', () => {
  it('Должен не пускать в production дефолтный admin/admin', () => {
    expect(findProductionConfigProblems(configSchema.parse({}))).toEqual([
      'ADMIN_PASSWORD: задайте пароль администратора не короче 12 символов',
      'ADMIN_PASSWORD: пароль администратора не должен совпадать с ADMIN_LOGIN',
      'SETTINGS_ENCRYPTION_KEY: задайте свой ключ шифрования ключей из «Настроек» (openssl rand -base64 48)',
    ]);
  });

  it('Должен не пускать пароль, совпадающий с логином', () => {
    const config = configSchema.parse({
      ADMIN_LOGIN: 'administrator',
      ADMIN_PASSWORD: 'administrator',
      SETTINGS_ENCRYPTION_KEY: SETTINGS_KEY,
    });

    expect(findProductionConfigProblems(config)).toEqual([
      'ADMIN_PASSWORD: пароль администратора не должен совпадать с ADMIN_LOGIN',
    ]);
  });

  it('Должен пропускать длинный пароль и свой ключ шифрования настроек', () => {
    expect(findProductionConfigProblems(configSchema.parse(SAFE))).toEqual([]);
  });

  it('Должен не пускать в production ключ шифрования настроек из кода', () => {
    expect(
      findProductionConfigProblems(configSchema.parse({ ADMIN_PASSWORD: STRONG_PASSWORD })),
    ).toEqual([
      'SETTINGS_ENCRYPTION_KEY: задайте свой ключ шифрования ключей из «Настроек» (openssl rand -base64 48)',
    ]);
    expect(() => configSchema.parse({ SETTINGS_ENCRYPTION_KEY: 'short' })).toThrow(
      'Ключ шифрования настроек должен быть не короче 32 символов',
    );
  });

  it('Должен не пускать ключ Comfy и фото по http, кроме адресов этой же машины', () => {
    const withUrls = (COMFYUI_CLOUD_BASE_URL: string, STORAGE_S3_ENDPOINT: string) =>
      findProductionConfigProblems(
        configSchema.parse({ ...SAFE, COMFYUI_CLOUD_BASE_URL, STORAGE_S3_ENDPOINT }),
      );

    expect(withUrls('http://cloud.comfy.org', 'http://s3.ru-1.storage.selcloud.ru')).toEqual([
      'COMFYUI_CLOUD_BASE_URL: только https — с каждым запросом уходит ключ comfy.org',
      'STORAGE_S3_ENDPOINT: только https — через него идут все фото',
    ]);
    expect(withUrls('http://127.0.0.1:8188', 'http://localhost:9000')).toEqual([]);
    expect(withUrls('http://[::1]:8188', 'https://s3.ru-7.storage.selcloud.ru')).toEqual([]);
  });

  it('Должен не пускать токен Яндекс Диска по http, кроме адресов этой же машины', () => {
    const withDiskUrl = (YANDEX_DISK_BASE_URL: string) =>
      findProductionConfigProblems(configSchema.parse({ ...SAFE, YANDEX_DISK_BASE_URL }));

    expect(withDiskUrl('http://cloud-api.yandex.net')).toEqual([
      'YANDEX_DISK_BASE_URL: только https — с каждым запросом уходит токен Яндекс Диска',
    ]);
    expect(withDiskUrl('http://127.0.0.1:9100')).toEqual([]);
  });

  it('Должен валить старт production с понятной ошибкой, а в разработке — пускать', () => {
    expect(() => new ZodValidatedConfigAdapter({}, { production: true })).toThrow(
      /Небезопасные переменные окружения для production:\n✖ ADMIN_PASSWORD/,
    );
    expect(() => new ZodValidatedConfigAdapter({})).not.toThrow();
    expect(() => new ZodValidatedConfigAdapter(SAFE, { production: true })).not.toThrow();
  });
});
