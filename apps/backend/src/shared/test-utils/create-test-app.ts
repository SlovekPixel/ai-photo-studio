import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '~/app.module';
import { configureApp } from '~/configs/app.config';
import { configureZod } from '~/configs/zod.config';
import { SESSION_STORE_PORT } from '~/core/auth/application/ports/session-store.port';
import { InMemorySessionStore } from '~/core/auth/specs/in-memory-session-store';
import { GENERATION_QUEUE_PORT } from '~/modules/generations/application/ports/generation-queue.port';
import { ARCHIVE_TICKETS_STORE_PORT } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import { InMemoryArchiveTicketsStore } from '~/modules/gallery/specs/in-memory-archive-tickets-store';
import { InMemoryGenerationQueueAdapter } from '~/modules/generations/specs/in-memory-generation-queue';
import { INVITE_STORE_PORT } from '~/modules/users/application/ports/invite-store.port';
import { InMemoryInviteStore } from '~/modules/users/specs/in-memory-invite-store';

/**
 * Полное приложение с той же настройкой, что в main.ts. БД — в памяти (env в vitest.config),
 * всё, что живёт в Redis, — тоже: сессии, ссылки-приглашения, пропуска на скачивание и очередь генераций
 * (InMemoryGenerationQueueAdapter, достаётся через app.get). Redis-адаптеры проверяются своими тестами.
 */
export const createTestApp = async (): Promise<NestExpressApplication> => {
  configureZod();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SESSION_STORE_PORT)
    .useValue(new InMemorySessionStore())
    .overrideProvider(INVITE_STORE_PORT)
    .useValue(new InMemoryInviteStore())
    .overrideProvider(ARCHIVE_TICKETS_STORE_PORT)
    .useValue(new InMemoryArchiveTicketsStore())
    .overrideProvider(GENERATION_QUEUE_PORT)
    .useValue(new InMemoryGenerationQueueAdapter())
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();

  configureApp(app);
  await app.init();

  return app;
};

/**
 * То же приложение с переменными окружения на время старта: конфиг читается один раз,
 * поэтому адрес фейкового внешнего сервиса нужно подставить до createTestApp().
 */
export const createTestAppWithEnv = async (
  env: Record<string, string>,
): Promise<NestExpressApplication> => {
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);

  try {
    return await createTestApp();
  } finally {
    for (const [key, value] of Object.entries(previous))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
};

let lastIp = 0;

/**
 * HTTP-клиент от имени отдельного IP. Тесты ходят с loopback, а trust proxy = loopback,
 * поэтому бэкенд верит X-Forwarded-For — так каждый тест получает свой счётчик блокировок.
 */
export const createClient = (app: NestExpressApplication, ip = `10.0.0.${++lastIp}`) => {
  const server = app.getHttpServer();

  return {
    ip,
    get: (url: string) => request(server).get(url).set('X-Forwarded-For', ip),
    post: (url: string) => request(server).post(url).set('X-Forwarded-For', ip),
    put: (url: string) => request(server).put(url).set('X-Forwarded-For', ip),
    patch: (url: string) => request(server).patch(url).set('X-Forwarded-For', ip),
    delete: (url: string) => request(server).delete(url).set('X-Forwarded-For', ip),
  };
};
