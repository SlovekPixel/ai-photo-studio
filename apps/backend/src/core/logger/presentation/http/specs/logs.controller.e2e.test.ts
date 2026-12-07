import type { NestExpressApplication } from '@nestjs/platform-express';
import type { LogsPageType } from 'types/logs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, createTestApp } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const HOUR = 3_600_000;

describe('Logs API (e2e)', () => {
  let app: NestExpressApplication;
  let adminToken: string;
  const adminIp = '10.1.0.1';

  const getLogs = async (query: Record<string, string | number> = {}) => {
    const params = new URLSearchParams(
      Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)])),
    );
    const response = await createClient(app, adminIp)
      .get(`/api/logs?${params}`)
      .set('Authorization', `Bearer ${adminToken}`);

    return { status: response.status, body: response.body as LogsPageType };
  };

  beforeAll(async () => {
    app = await createTestApp();

    const response = await createClient(app, adminIp).post('/api/auth/login').send(ADMIN);
    adminToken = response.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Должен закрывать журнал без токена', async () => {
    const response = await createClient(app).get('/api/logs');

    expect(response.status).toBe(401);
  });

  it('Должен отдавать страницу: записи, total, page, pageSize', async () => {
    const { status, body } = await getLogs({ ip: adminIp });
    const login = body.items.find(({ path }) => path === '/api/auth/login');

    expect(status).toBe(200);
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: body.items.length });
    expect(login).toEqual({
      id: expect.any(Number),
      timestamp: expect.any(String),
      level: 'log',
      context: 'HTTP',
      message: expect.stringMatching(/^POST \/api\/auth\/login 200 \d+ms$/),
      method: 'POST',
      path: '/api/auth/login',
      statusCode: 200,
      ip: adminIp,
      comment: 'Вход: admin',
      durationMs: expect.any(Number),
    });
  });

  it('Должен показывать в журнале неудачные попытки и блокировку IP', async () => {
    const attacker = createClient(app);
    for (let attempt = 0; attempt < 3; attempt++)
      await attacker.post('/api/auth/login').send({ login: 'admin', password: 'wrong' });

    const { items } = (await getLogs({ ip: attacker.ip })).body;

    expect(items.map(({ statusCode, context }) => statusCode ?? context)).toEqual([
      429,
      'Security',
      401,
      401,
    ]);
    expect(items[1]).toMatchObject({
      level: 'warn',
      message: `IP ${attacker.ip} заблокирован на 10 мин.`,
      comment: 'Неудачных попыток: 3, последняя — Неверный логин или пароль',
    });
  });

  it('Должен листать страницы и сортировать по времени в обе стороны', async () => {
    const { total } = (await getLogs()).body;
    const firstPage = (await getLogs({ pageSize: 2 })).body;
    const secondPage = (await getLogs({ pageSize: 2, page: 2 })).body;
    const oldestFirst = (await getLogs({ pageSize: 2, sort: 'asc' })).body;

    expect(firstPage.total).toBeGreaterThanOrEqual(total);
    expect(firstPage.items).toHaveLength(2);
    expect(secondPage.items[0]!.id).toBeLessThan(firstPage.items[1]!.id);
    expect(oldestFirst.items[0]!.id).toBeLessThan(oldestFirst.items[1]!.id);
  });

  it('Должен не писать в журнал успешное чтение журнала, но писать попытку без доступа', async () => {
    const outsider = createClient(app);
    await outsider.get('/api/logs');

    const reads = (await getLogs({ search: 'GET /api/logs' })).body.items;

    // успешных (200) чтений нет — только отказы, в том числе наш
    expect(reads.every(({ statusCode }) => statusCode === 401)).toBe(true);
    expect(reads).toContainEqual(expect.objectContaining({ statusCode: 401, ip: outsider.ip }));
  });

  it('Должен не писать обычные успешные запросы, а подписанные действия и ошибки — писать', async () => {
    const client = createClient(app);
    const { accessToken } = (await client.post('/api/auth/login').send(ADMIN)).body;
    await client.get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    await client.get('/api/auth/me');

    const { items } = (await getLogs({ ip: client.ip })).body;

    expect(items.map(({ path, statusCode, comment }) => [path, statusCode, comment])).toEqual([
      ['/api/auth/me', 401, expect.any(String)],
      ['/api/auth/login', 200, 'Вход: admin'],
    ]);
  });

  it('Должен искать по подстроке без учёта регистра', async () => {
    const { items } = (await getLogs({ search: 'ВХОД: ADMIN' })).body;

    expect(items.length).toBeGreaterThan(0);
    expect(items.every(({ comment }) => comment === 'Вход: admin')).toBe(true);
  });

  it('Должен исключать параметры URL из ответа об ошибке и журнала', async () => {
    const client = createClient(app);
    const response = await client.get('/api/missing?ticket=test-value').expect(404);
    const { items } = (await getLogs({ ip: client.ip })).body;

    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toMatchObject({
      path: '/api/missing',
      message: 'Cannot GET /api/missing',
    });
    expect(items).toContainEqual(
      expect.objectContaining({ path: '/api/missing', comment: 'Cannot GET /api/missing' }),
    );
    expect(JSON.stringify(items)).not.toContain('test-value');
  });

  it('Должен фильтровать по периоду «с» и «до»', async () => {
    const future = new Date(Date.now() + HOUR).toISOString();
    const past = new Date(Date.now() - HOUR).toISOString();

    expect((await getLogs({ from: future })).body.total).toBe(0);
    expect((await getLogs({ to: past })).body.total).toBe(0);
    expect((await getLogs({ from: past, to: future })).body.total).toBeGreaterThan(0);
  });

  it('Должен валидировать параметры запроса', async () => {
    const reversed = await getLogs({
      from: new Date().toISOString(),
      to: new Date(Date.now() - HOUR).toISOString(),
    });
    const tooBig = await getLogs({ pageSize: 1000 });

    expect(reversed.status).toBe(400);
    expect(reversed.body).toMatchObject({
      details: expect.stringContaining('to: Дата «С» должна быть не позже даты «До»'),
    });
    expect(tooBig.status).toBe(400);
  });
});
