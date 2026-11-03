import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UploadSlotsService } from '~/core/rate-limit/application/services/upload-slots.service';
import { createClient, createTestApp } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const RATE_LIMIT_MESSAGE = 'Слишком много запросов. Попробуйте чуть позже';
const UPLOADS_LIMIT_MESSAGE = 'Слишком много загрузок одновременно';
const SOME_SET_ID = '0b9d6a3e-6f3c-4a59-9a8f-00000000000a';

describe('Защита API (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Заголовки', () => {
    it('Должен отдавать защитные заголовки и не выдавать, что внутри Express', async () => {
      const response = await createClient(app).post('/api/auth/login').send(ADMIN);

      expect(response.headers).not.toHaveProperty('x-powered-by');
      expect(response.headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'SAMEORIGIN',
        'strict-transport-security': expect.stringContaining('max-age='),
        'content-security-policy': expect.stringContaining("frame-ancestors 'self'"),
      });
    });

    it('Должен отдавать полный путь запроса в ошибке', async () => {
      const response = await createClient(app).get('/api/nope');

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ path: '/api/nope' });
    });
  });

  describe('Сессии', () => {
    it('Должен держать у пользователя не больше 3 сессий: четвёртый вход вытесняет самую старую', async () => {
      const tokens: string[] = [];
      for (let login = 0; login < 4; login++)
        tokens.push((await createClient(app).post('/api/auth/login').send(ADMIN)).body.accessToken);

      const statuses = await Promise.all(
        tokens.map((token) =>
          createClient(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${token}`)
            .then(({ status }) => status),
        ),
      );

      expect(statuses).toEqual([401, 200, 200, 200]);
    });
  });

  describe('Лимит запросов', () => {
    it('Должен пускать с одного IP не больше 10 входов в минуту, даже успешных', async () => {
      const client = createClient(app);

      for (let attempt = 1; attempt <= 10; attempt++)
        expect((await client.post('/api/auth/login').send(ADMIN)).status).toBe(200);

      const limited = await client.post('/api/auth/login').send(ADMIN);

      expect(limited.status).toBe(429);
      expect(limited.body).toMatchObject({ statusCode: 429, message: RATE_LIMIT_MESSAGE });
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
      // другой IP лимит не задевает
      expect((await createClient(app).post('/api/auth/login').send(ADMIN)).status).toBe(200);
    });

    it('Должен отсекать пачку параллельных запросов на входе, до обработчика', async () => {
      const client = createClient(app);

      const statuses = await Promise.all(
        Array.from({ length: 30 }, () =>
          client
            .post('/api/registration/check')
            .send({ token: 'made-up-token' })
            .then(({ status }) => status),
        ),
      );

      // до проверки токена дошли ровно 10 (404), остальные отрезаны лимитом
      expect(statuses.filter((status) => status === 404)).toHaveLength(10);
      expect(statuses.filter((status) => status === 429)).toHaveLength(20);
    });

    it('Должен не ограничивать так строго обычные эндпоинты', async () => {
      const client = createClient(app);
      const { accessToken } = (await client.post('/api/auth/login').send(ADMIN)).body;

      const statuses = await Promise.all(
        Array.from({ length: 30 }, () =>
          client
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${accessToken}`)
            .then(({ status }) => status),
        ),
      );

      expect(statuses.every((status) => status === 200)).toBe(true);
    });
  });

  describe('Загрузки с файлами', () => {
    it('Должен отказывать в третьей одновременной загрузке пользователя ещё до чтения файлов — во всех формах сразу', async () => {
      const client = createClient(app);
      const { accessToken } = (await client.post('/api/auth/login').send(ADMIN)).body;
      const slots = app.get(UploadSlotsService);
      // две загрузки администратора уже идут
      const releases = [slots.tryAcquire(ADMIN.login)!, slots.tryAcquire(ADMIN.login)!];

      const photos = () =>
        client
          .post(`/api/photo-sets/${SOME_SET_ID}/photos`)
          .set('Authorization', `Bearer ${accessToken}`)
          .attach('files', Buffer.from('png'), 'a.png');
      const generation = () =>
        client
          .post('/api/generations/gpt-covers')
          .set('Authorization', `Bearer ${accessToken}`)
          .field('setId', SOME_SET_ID)
          .field('prompt', 'Перекрась')
          .attach('baseImage', Buffer.from('png'), 'base.png');

      for (const response of [await photos(), await generation()])
        expect(response.body).toMatchObject({ statusCode: 429, message: UPLOADS_LIMIT_MESSAGE });

      // освободившийся слот снова пускает
      releases[0]();
      expect((await photos()).status).not.toBe(429);

      // запрос закончился — его слот вернулся: свободен снова один из двух
      await vi.waitFor(() => {
        const release = slots.tryAcquire(ADMIN.login);
        expect(release).not.toBeNull();
        release!();
      });
      releases[1]();
    });
  });
});
