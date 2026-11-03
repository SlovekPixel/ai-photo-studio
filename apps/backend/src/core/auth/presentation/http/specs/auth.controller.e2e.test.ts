import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, createTestApp } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const WRONG = { login: 'admin', password: 'wrong' };
const TWELVE_HOURS = 12 * 3_600_000;
const IP_BLOCKED = 'Слишком много неудачных попыток. Доступ с вашего IP временно заблокирован';

const getRefreshCookie = (response: Response) =>
  response.get('Set-Cookie')?.find((cookie) => cookie.startsWith('refresh_token='));

/** Значение для заголовка Cookie: только пара name=value без атрибутов. */
const toCookieHeader = (setCookie: string) => setCookie.split(';')[0]!;

describe('Auth API (e2e)', () => {
  let app: NestExpressApplication;

  const client = () => {
    const http = createClient(app);

    return {
      ...http,
      login: (body: object) => http.post('/api/auth/login').send(body),
      refresh: (cookie: string) => http.post('/api/auth/refresh').set('Cookie', cookie),
      me: (accessToken: string) =>
        http.get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`),
      loginAsAdmin: async () => {
        const response = await http.post('/api/auth/login').send(ADMIN);
        const setCookie = getRefreshCookie(response);

        if (!setCookie) throw new Error('Логин не вернул refresh-cookie');

        return {
          accessToken: response.body.accessToken as string,
          cookie: toCookieHeader(setCookie),
        };
      },
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Защита эндпоинтов', () => {
    it('Должен закрывать эндпоинты без токена ошибкой в едином формате и считать попытку', async () => {
      const response = await client().get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        statusCode: 401,
        timestamp: expect.any(String),
        path: '/api/auth/me',
        message: 'Требуется авторизация',
        details: 'Неудачная попытка 1 из 3',
      });
    });

    it('Должен отклонять поддельный access-токен', async () => {
      const response = await client().me('forged.jwt.token');

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({ message: 'Токен доступа недействителен или истёк' });
    });
  });

  describe('Вход', () => {
    it('Должен возвращать 400 с подробностями, если тело запроса не прошло zod-валидацию', async () => {
      const response = await client().login({ login: '   ' });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ statusCode: 400, message: 'Ошибка валидации' });
      expect(response.body.details).toContain('login: Введите логин');
      expect(response.body.details).toContain('password:');
    });

    it('Должен возвращать 400 в едином формате на битый JSON', async () => {
      const response = await client()
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"login":');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ statusCode: 400, path: '/api/auth/login' });
    });

    it('Должен возвращать 401 с номером попытки и не ставить cookie при неверном пароле', async () => {
      const response = await client().login(WRONG);

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        message: 'Неверный логин или пароль',
        details: 'Неудачная попытка 1 из 3',
      });
      expect(getRefreshCookie(response)).toBeUndefined();
    });

    it('Должен выдавать access в теле, refresh в httpOnly cookie и сессию на 12 часов', async () => {
      const startedAt = Date.now();
      const user = client();
      const response = await user.login(ADMIN);
      const setCookie = getRefreshCookie(response);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        accessToken: expect.any(String),
        user: { id: 'admin', login: 'admin', isAdmin: true },
        sessionExpiresAt: expect.any(String),
      });
      expect(response.body).not.toHaveProperty('refreshToken');

      const sessionExpiresAt = Date.parse(response.body.sessionExpiresAt);
      expect(sessionExpiresAt - startedAt).toBeGreaterThanOrEqual(TWELVE_HOURS - 1_000);
      expect(sessionExpiresAt - startedAt).toBeLessThanOrEqual(TWELVE_HOURS + 1_000);

      expect(setCookie).toMatch(/HttpOnly/);
      expect(setCookie).toMatch(/Path=\/api\/auth/);
      expect(setCookie).toMatch(/SameSite=Strict/);

      const current = await user.me(response.body.accessToken);

      expect(current.status).toBe(200);
      expect(current.body).toEqual({ id: 'admin', login: 'admin', isAdmin: true });
    });
  });

  describe('Refresh', () => {
    it('Должен выдавать рабочий access и ротировать refresh-cookie', async () => {
      const user = client();
      const { cookie } = await user.loginAsAdmin();

      const response = await user.refresh(cookie);
      const rotatedCookie = getRefreshCookie(response);

      expect(response.status).toBe(200);
      expect(rotatedCookie).toBeDefined();
      expect(toCookieHeader(rotatedCookie!)).not.toBe(cookie);
      expect((await user.me(response.body.accessToken)).status).toBe(200);
    });

    it('Должен принимать старый refresh сразу после ротации (параллельная вкладка)', async () => {
      const user = client();
      const { cookie } = await user.loginAsAdmin();

      await user.refresh(cookie);
      const parallel = await user.refresh(cookie);

      expect(parallel.status).toBe(200);
    });

    it('Должен отвечать 401 без refresh-cookie', async () => {
      const response = await client().post('/api/auth/refresh');

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({ message: 'Требуется авторизация' });
    });

    it('Должен отвечать 401 и стирать cookie при поддельном refresh', async () => {
      const response = await client().refresh('refresh_token=forged');

      expect(response.status).toBe(401);
      expect(getRefreshCookie(response)).toMatch(/Expires=Thu, 01 Jan 1970/);
    });
  });

  describe('Активность и выход', () => {
    it('Должен засчитывать активность по access-токену', async () => {
      const user = client();
      const { accessToken } = await user.loginAsAdmin();

      const response = await user
        .post('/api/auth/activity')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(204);
    });

    it('Должен отзывать сессию: и access, и refresh перестают работать', async () => {
      const user = client();
      const { accessToken, cookie } = await user.loginAsAdmin();

      const logout = await user.post('/api/auth/logout').set('Cookie', cookie);

      expect(logout.status).toBe(204);
      expect(getRefreshCookie(logout)).toMatch(/Expires=Thu, 01 Jan 1970/);

      // access ещё не истёк по времени, но сессии в памяти уже нет
      const current = await user.me(accessToken);

      expect(current.status).toBe(401);
      expect(current.body).toMatchObject({ message: 'Сессия истекла, войдите заново' });
      expect((await user.refresh(cookie)).status).toBe(401);
    });

    it('Должен отвечать 204 на logout без cookie', async () => {
      expect((await client().post('/api/auth/logout')).status).toBe(204);
    });
  });

  describe('Блокировка IP', () => {
    it('Должен блокировать IP на третьем неверном пароле, даже для верного пароля', async () => {
      const attacker = client();

      const statuses = [];
      for (let attempt = 0; attempt < 3; attempt++) statuses.push(await attacker.login(WRONG));

      expect(statuses.map(({ status }) => status)).toEqual([401, 401, 429]);
      expect(statuses[1]!.body.details).toBe('Неудачная попытка 2 из 3');
      expect(statuses[2]!.body).toMatchObject({
        statusCode: 429,
        message: IP_BLOCKED,
        details: 'Попробуйте через 10 мин.',
      });

      const blocked = await attacker.login(ADMIN);

      expect(blocked.status).toBe(429);
      expect(blocked.body).toMatchObject({ message: IP_BLOCKED });
      // другие IP это не затрагивает
      expect((await client().login(ADMIN)).status).toBe(200);
    });

    it('Должен блокировать IP после трёх запросов без токена — и закрывать ему весь API', async () => {
      const user = client();
      const { accessToken } = await user.loginAsAdmin();

      const statuses = [];
      for (let attempt = 0; attempt < 3; attempt++)
        statuses.push((await user.get('/api/auth/me')).status);

      expect(statuses).toEqual([401, 401, 429]);
      // даже с валидным токеном: блокируется IP, а не сессия
      expect((await user.me(accessToken)).status).toBe(429);
    });

    it('Должен не считать ошибкой недействительный токен — это штатный повод для refresh', async () => {
      const user = client();

      for (let attempt = 0; attempt < 5; attempt++)
        expect((await user.me('expired.or.forged')).status).toBe(401);

      expect((await user.login(ADMIN)).status).toBe(200);
    });

    it('Должен обнулять счётчик после успешного входа', async () => {
      const user = client();

      await user.login(WRONG);
      await user.login(WRONG);
      await user.login(ADMIN);
      await user.login(WRONG);
      const response = await user.login(WRONG);

      expect(response.status).toBe(401);
      expect(response.body.details).toBe('Неудачная попытка 2 из 3');
    });
  });
});
