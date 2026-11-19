import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { durationSchema } from '~/core/config/domain/schemas/duration.schema';

// Без явного секрета — случайный, один на процесс: перезагрузка кода в dev вход не сбрасывает, а рестарт
// бэкенда сбрасывает — токены старого процесса не пройдут проверку, сессии в Redis просто истекут.
// Чтобы вход переживал рестарт и деплой — задать явно
const createJwtSecretSchema = () =>
  z
    .string()
    .min(32, 'Секрет JWT должен быть не короче 32 символов')
    .default(randomBytes(32).toString('base64url'));

/**
 * Ключ шифрования ключей сервисов из «Настроек» — только для разработки: в коде он известен всем,
 * поэтому production с ним не запускается (production-config.rule).
 */
export const DEV_SETTINGS_ENCRYPTION_KEY = 'dev-only-settings-encryption-key-not-for-production';

export const configSchema = z.object({
  BACKEND_PORT: z.coerce.number().int().min(1).max(65_535).default(5500),
  // Адрес, который слушает prod-сборка (в dev его задаёт Vite). 127.0.0.1 — API доступен только через прокси
  // на этой же машине; 0.0.0.0 — в контейнере или когда прокси на другой машине
  BACKEND_HOST: z.string().trim().min(1).default('127.0.0.1'),
  // Express `trust proxy`: от каких прокси верить X-Forwarded-For при определении IP клиента
  TRUST_PROXY: z.string().min(1).default('loopback'),

  ADMIN_LOGIN: z.string().min(1).default('admin'),
  ADMIN_PASSWORD: z.string().min(1).default('admin'),

  JWT_ACCESS_SECRET: createJwtSecretSchema(),
  JWT_REFRESH_SECRET: createJwtSecretSchema(),

  // prefault, а не default: значение по умолчанию тоже проходит transform в миллисекунды
  JWT_ACCESS_EXPIRES_IN: durationSchema.prefault('5m'),
  SESSION_IDLE_TIMEOUT: durationSchema.prefault('30m'),
  SESSION_MAX_LIFETIME: durationSchema.prefault('12h'),
  // Входов без выхода у одного пользователя не накопится больше: старые сессии вытесняются
  SESSION_MAX_PER_USER: z.coerce.number().int().min(1).default(3),

  // Неудачный вход или запрос без токена: столько ошибок за окно — и IP блокируется
  AUTH_MAX_FAILURES: z.coerce.number().int().min(1).default(3),
  AUTH_FAILURE_WINDOW: durationSchema.prefault('10m'),
  AUTH_BLOCK_DURATION: durationSchema.prefault('10m'),

  // Сколько запросов с одного IP принимает один эндпоинт за окно; вход и регистрация — строже
  RATE_LIMIT_WINDOW: durationSchema.prefault('1m'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),

  // Путь к файлу SQLite относительно рабочей папки бэкенда; ':memory:' — БД в памяти (тесты)
  DATABASE_PATH: z.string().min(1).default('data/ai-photo-studio.sqlite'),
  // S3 Selectel — фото галереи. Без бакета и ключей приложение стартует, но загрузка и просмотр фото
  // отвечают понятной ошибкой. Endpoint и регион — пул бакета: ru-1 — Санкт-Петербург, ru-7 и gis-1 — Москва
  STORAGE_S3_ENDPOINT: z.url().default('https://s3.ru-1.storage.selcloud.ru'),
  STORAGE_S3_REGION: z.string().trim().min(1).default('ru-1'),
  STORAGE_S3_BUCKET: z.string().trim().default(''),
  // S3-ключи сервисного пользователя из панели Selectel
  STORAGE_S3_ACCESS_KEY_ID: z.string().trim().default(''),
  STORAGE_S3_SECRET_ACCESS_KEY: z.string().trim().default(''),

  // Сколько живёт ссылка-приглашение; потом бэкенд удаляет её сам
  INVITE_TTL: durationSchema.prefault('5m'),

  // Ключами Comfy и Яндекс Диска администратор управляет в «Настройках»; в БД они лежат зашифрованными этим
  // ключом (AES-256-GCM). Сменили или потеряли — ключи сервисов придётся ввести в «Настройках» заново
  SETTINGS_ENCRYPTION_KEY: z
    .string()
    .min(32, 'Ключ шифрования настроек должен быть не короче 32 символов')
    .default(DEV_SETTINGS_ENCRYPTION_KEY),
  // Устарело: ключ comfy.org задаётся в «Настройках». Значение отсюда переносится туда один раз, при первом
  // запуске, если на сайте ключ ещё не задавали
  COMFYUI_API_KEY: z.string().trim().default(''),
  COMFYUI_CLOUD_BASE_URL: z.url().default('https://cloud.comfy.org'),
  // Сколько ждать одну задачу Cloud с момента отправки
  COMFYUI_WORKFLOW_TIMEOUT: durationSchema.prefault('5m'),
  COMFYUI_POLL_INTERVAL: durationSchema.prefault('2s'),
  // Сколько генераций выполняется одновременно; остальные ждут в очереди. 1 — строго друг за другом.
  // У пользователя в очереди или в работе — не больше одной
  GENERATION_MAX_ACTIVE_JOBS: z.coerce.number().int().min(1).default(1),
  // Устарело, как и COMFYUI_API_KEY: токен Яндекс Диска задаётся в «Настройках» и переносится туда отсюда один раз
  YANDEX_DISK_TOKEN: z.string().trim().default(''),
  YANDEX_DISK_BASE_URL: z.url().default('https://cloud-api.yandex.net'),
  // Redis: сессии, ссылки-приглашения и очередь генераций (BullMQ). Для разработки — docker compose up -d в корне репозитория
  REDIS_URL: z.string().trim().min(1).default('redis://127.0.0.1:6379'),

  // Минимальный уровень вывода в консоль; журнал в БД пишется независимо от него
  LOG_LEVEL: z.enum(['verbose', 'debug', 'log', 'warn', 'error', 'fatal', 'silent']).default('log'),
  LOG_RETENTION: durationSchema.prefault('24h'),
  LOG_CLEANUP_INTERVAL: durationSchema.prefault('1h'),

  ENABLE_SWAGGER: z.stringbool().default(false),
});

export type ConfigSchemaType = z.infer<typeof configSchema>;
