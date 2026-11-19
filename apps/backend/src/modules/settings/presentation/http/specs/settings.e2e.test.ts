import type { NestExpressApplication } from '@nestjs/platform-express';
import type { IntegrationsListType, IntegrationType } from 'types/settings';
import type { CreatedInviteType } from 'types/users';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { startFakeComfy } from '~/modules/generations/specs/fake-comfy-server';
import {
  FAKE_DISK_TOKEN,
  type FakeYandexDiskType,
  startFakeYandexDisk,
} from '~/modules/yandex-disk/specs/fake-yandex-disk-server';
import { createClient, createTestAppWithEnv } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';
const COMFY_KEY = 'comfyui-valid-key-123';
const MISSING_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';

describe('Settings API (e2e)', () => {
  let app: NestExpressApplication;
  let comfy: Awaited<ReturnType<typeof startFakeComfy>>;
  let disk: FakeYandexDiskType;
  let s3: FakeS3Type;
  const tokens = { admin: '', maria: '' };
  const ips = { admin: '10.11.0.1', maria: '10.11.0.2' } as const;

  const as = (who: keyof typeof tokens) => {
    const http = createClient(app, ips[who]);
    const auth = `Bearer ${tokens[who]}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
      put: (url: string) => http.put(url).set('Authorization', auth),
      delete: (url: string) => http.delete(url).set('Authorization', auth),
    };
  };

  const integrations = async () =>
    ((await as('admin').get('/api/settings/integrations').expect(200)).body as IntegrationsListType)
      .items;

  beforeAll(async () => {
    comfy = await startFakeComfy();
    comfy.state.validKey = COMFY_KEY;
    disk = await startFakeYandexDisk();
    s3 = await startFakeS3();
    // ключей в окружении нет — их задаёт администратор
    app = await createTestAppWithEnv({
      ...s3.env,
      COMFYUI_CLOUD_BASE_URL: comfy.url,
      YANDEX_DISK_BASE_URL: disk.url,
    });

    tokens.admin = (
      await createClient(app, ips.admin).post('/api/auth/login').send(ADMIN)
    ).body.accessToken;
    const { token } = (
      await as('admin').post('/api/invites').send({ login: 'maria', description: 'Мария' })
    ).body as CreatedInviteType;
    await createClient(app)
      .post('/api/registration')
      .send({ token, password: PASSWORD, passwordConfirm: PASSWORD });
    tokens.maria = (
      await createClient(app, ips.maria)
        .post('/api/auth/login')
        .send({ login: 'maria', password: PASSWORD })
    ).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await comfy.close();
    await disk.close();
    await s3.close();
  });

  it('Должен пускать в «Настройки» только администратора', async () => {
    const responses = await Promise.all([
      as('maria').get('/api/settings/integrations'),
      as('maria').put('/api/settings/integrations/comfyui').send({ value: COMFY_KEY }),
      as('maria').delete('/api/settings/integrations/comfyui'),
    ]);

    for (const response of responses) expect(response.status).toBe(403);
    expect((await createClient(app).get('/api/settings/integrations')).status).toBe(401);
  });

  it('Должен сначала показывать, что ключей нет, а генерацию и выгрузку — недоступными', async () => {
    expect(await integrations()).toEqual([
      { name: 'comfyui', configured: false, updatedAt: null, updatedBy: null },
      { name: 'yandex-disk', configured: false, updatedAt: null, updatedBy: null },
    ]);
    expect((await as('maria').get('/api/generations/status')).body).toMatchObject({
      apiKeyConfigured: false,
    });
    expect((await as('maria').get('/api/yandex-disk/status')).body).toEqual({ configured: false });

    const started = await as('maria')
      .post('/api/generations/nbp-funnel-adaptive')
      .send({ firstSetId: MISSING_ID, secondSetId: MISSING_ID, prompt: 'Адаптив' });
    expect(started.status).toBe(503);
    expect(started.body.message).toBe('Не задан ключ ComfyUI');
  });

  it('Должен не сохранять ключ, который Comfy Cloud не принял', async () => {
    const response = await as('admin')
      .put('/api/settings/integrations/comfyui')
      .send({ value: 'wrong-key' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('API-ключ Comfy неверный или отозван');
    expect(response.body.details).toContain('Ключ не сохранён');
    expect((await integrations())[0]).toMatchObject({ configured: false });
  });

  it('Должен сохранять принятый ключ ComfyUI — зашифрованным и не отдавая его наружу', async () => {
    const response = await as('admin')
      .put('/api/settings/integrations/comfyui')
      .send({ value: ` ${COMFY_KEY} ` });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      name: 'comfyui',
      configured: true,
      updatedAt: expect.any(String),
      updatedBy: 'admin',
    } satisfies Record<keyof IntegrationType, unknown>);
    expect(JSON.stringify(await integrations())).not.toContain(COMFY_KEY);
    const stored = app
      .get(SqliteDatabase)
      .prepare("SELECT value FROM integration_secrets WHERE name = 'comfyui'")
      .get() as { value: string };
    expect(stored.value).toMatch(/^v1:/);
    expect(stored.value).not.toContain(COMFY_KEY);

    // генерация доступна сразу, без рестарта; Cloud получает ключ из «Настроек»
    expect((await as('maria').get('/api/generations/status')).body).toMatchObject({
      apiKeyConfigured: true,
      cloud: { ok: true },
    });
    expect(comfy.received('GET', '/api/queue').at(-1)?.headers['x-api-key']).toBe(COMFY_KEY);
  });

  it('Должен сохранять токен Яндекс Диска, только если Диск его принял', async () => {
    const rejected = await as('admin')
      .put('/api/settings/integrations/yandex-disk')
      .send({ value: 'foreign-token' });
    expect(rejected.status).toBe(400);
    expect(rejected.body.message).toBe('Яндекс Диск не принял токен');

    const saved = await as('admin')
      .put('/api/settings/integrations/yandex-disk')
      .send({ value: FAKE_DISK_TOKEN });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ name: 'yandex-disk', configured: true });
    // проверка создала общую папку сайта
    expect(disk.folders.has('ai_photo_studio')).toBe(true);
    expect((await as('maria').get('/api/yandex-disk/status')).body).toEqual({ configured: true });
  });

  it('Должен проверять тело запроса и название сервиса', async () => {
    const empty = await as('admin').put('/api/settings/integrations/comfyui').send({ value: ' ' });
    const unknown = await as('admin').put('/api/settings/integrations/openai').send({ value: 'x' });
    const cyrillic = await as('admin')
      .put('/api/settings/integrations/comfyui')
      .send({ value: 'ключ' });

    expect(empty.status).toBe(400);
    expect(JSON.stringify(empty.body)).toContain('Введите ключ');
    expect(unknown.status).toBe(400);
    expect(JSON.stringify(unknown.body)).toContain('Неизвестный сервис');
    expect(cyrillic.status).toBe(400);
    expect(JSON.stringify(cyrillic.body)).toContain('Ключ — латиница, цифры и знаки, без пробелов');
  });

  it('Должен удалять ключ — генерация сразу становится недоступна', async () => {
    const response = await as('admin').delete('/api/settings/integrations/comfyui');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: 'comfyui', configured: false, updatedBy: 'admin' });
    expect((await as('maria').get('/api/generations/status')).body).toMatchObject({
      apiKeyConfigured: false,
    });
    // токен Яндекс Диска не тронут
    expect((await integrations())[1]).toMatchObject({ configured: true });
  });
});
