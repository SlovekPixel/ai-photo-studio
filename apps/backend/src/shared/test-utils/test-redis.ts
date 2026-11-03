import { Redis } from 'ioredis';

/**
 * Адрес отдельной базы настоящего Redis (docker compose up -d) для файла тестов. Файлы идут параллельно
 * и чистят свою базу целиком, поэтому номер у каждого свой. Другой Redis — TEST_REDIS_URL.
 */
export const getTestRedisUrl = (db: number): string => {
  const url = new URL(process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379');
  url.pathname = `/${db}`;

  return url.toString();
};

/** Очищает базу. false — Redis не отвечает: тесты на нём пропускаются. */
export const flushTestRedis = async (url: string): Promise<boolean> => {
  const redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });

  try {
    await redis.connect();
    await redis.flushdb();

    return true;
  } catch {
    return false;
  } finally {
    redis.disconnect();
  }
};
