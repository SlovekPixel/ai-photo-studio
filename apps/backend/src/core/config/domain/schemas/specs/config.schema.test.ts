import { describe, expect, it } from 'vitest';
import { configSchema } from '~/core/config/domain/schemas/config.schema';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('configSchema', () => {
  it('Должен подставлять дефолты и переводить длительности в миллисекунды', () => {
    expect(configSchema.parse({})).toEqual({
      BACKEND_PORT: 5500,
      BACKEND_HOST: '127.0.0.1',
      TRUST_PROXY: 'loopback',
      ADMIN_LOGIN: 'admin',
      ADMIN_PASSWORD: 'admin',
      JWT_ACCESS_SECRET: expect.any(String),
      JWT_REFRESH_SECRET: expect.any(String),
      JWT_ACCESS_EXPIRES_IN: 5 * MINUTE,
      SESSION_IDLE_TIMEOUT: 30 * MINUTE,
      SESSION_MAX_LIFETIME: 12 * HOUR,
      SESSION_MAX_PER_USER: 3,
      AUTH_MAX_FAILURES: 3,
      AUTH_FAILURE_WINDOW: 10 * MINUTE,
      AUTH_BLOCK_DURATION: 10 * MINUTE,
      RATE_LIMIT_WINDOW: MINUTE,
      RATE_LIMIT_MAX: 300,
      DATABASE_PATH: 'data/ai-photo-studio.sqlite',
      STORAGE_S3_ENDPOINT: 'https://s3.ru-1.storage.selcloud.ru',
      STORAGE_S3_REGION: 'ru-1',
      STORAGE_S3_BUCKET: '',
      STORAGE_S3_ACCESS_KEY_ID: '',
      STORAGE_S3_SECRET_ACCESS_KEY: '',
      INVITE_TTL: 5 * MINUTE,
      SETTINGS_ENCRYPTION_KEY: 'dev-only-settings-encryption-key-not-for-production',
      COMFYUI_API_KEY: '',
      COMFYUI_CLOUD_BASE_URL: 'https://cloud.comfy.org',
      COMFYUI_WORKFLOW_TIMEOUT: 5 * MINUTE,
      COMFYUI_POLL_INTERVAL: 2_000,
      GENERATION_MAX_ACTIVE_JOBS: 1,
      YANDEX_DISK_TOKEN: '',
      YANDEX_DISK_BASE_URL: 'https://cloud-api.yandex.net',
      REDIS_URL: 'redis://127.0.0.1:6379',
      LOG_LEVEL: 'log',
      LOG_RETENTION: 24 * HOUR,
      LOG_CLEANUP_INTERVAL: HOUR,
      ENABLE_SWAGGER: false,
    });
  });

  it('Должен генерировать разные секреты для access и refresh', () => {
    const { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } = configSchema.parse({});

    expect(JWT_ACCESS_SECRET).not.toBe(JWT_REFRESH_SECRET);
    expect(JWT_ACCESS_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it('Должен держать случайные секреты одними на процесс: пересоздание приложения не обрывает вход', () => {
    const first = configSchema.parse({});
    const second = configSchema.parse({});

    expect(second.JWT_ACCESS_SECRET).toBe(first.JWT_ACCESS_SECRET);
    expect(second.JWT_REFRESH_SECRET).toBe(first.JWT_REFRESH_SECRET);
  });

  it('Должен разбирать значения из env-строк', () => {
    const config = configSchema.parse({
      BACKEND_PORT: '3000',
      SESSION_IDLE_TIMEOUT: '500ms',
      SESSION_MAX_LIFETIME: '1d',
      AUTH_MAX_FAILURES: '5',
      ENABLE_SWAGGER: 'true',
    });

    expect(config).toMatchObject({
      BACKEND_PORT: 3000,
      SESSION_IDLE_TIMEOUT: 500,
      SESSION_MAX_LIFETIME: 24 * HOUR,
      AUTH_MAX_FAILURES: 5,
      ENABLE_SWAGGER: true,
    });
  });

  it('Должен отклонять длительность в неизвестном формате', () => {
    expect(configSchema.safeParse({ SESSION_IDLE_TIMEOUT: '15 minutes' }).success).toBe(false);
  });

  it('Должен отклонять слишком короткий секрет JWT и неизвестный уровень логов', () => {
    expect(configSchema.safeParse({ JWT_ACCESS_SECRET: 'short' }).success).toBe(false);
    expect(configSchema.safeParse({ LOG_LEVEL: 'trace' }).success).toBe(false);
  });
});
