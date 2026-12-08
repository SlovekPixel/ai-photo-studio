import type { NestExpressApplication } from '@nestjs/platform-express';
import type { IntegrationsListType, IntegrationType } from 'types/settings';
import type { CreatedInviteType } from 'types/users';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ScryptPasswordHasherAdapter } from '~/core/accounts/infrastructure/adapters/scrypt-password-hasher.adapter';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import {
  SECRET_CIPHER_PORT,
  type ISecretCipherPort,
} from '~/core/secrets/application/ports/secret-cipher.port';
import { StorageActivityService } from '~/core/storage/application/services/storage-activity.service';
import { ManagedS3StorageAdapter } from '~/core/storage/infrastructure/adapters/managed-s3-storage.adapter';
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
      as('maria').get('/api/settings/storage'),
      as('maria').put('/api/settings/storage').send({}),
      as('maria').put('/api/settings/password').send({}),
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

  it('Открывает форму S3 на чистой установке и сохраняет первый бакет', async () => {
    const freshApp = await createTestAppWithEnv({
      ...s3.env,
      STORAGE_S3_BUCKET: '',
      STORAGE_S3_ACCESS_KEY_ID: '',
      STORAGE_S3_SECRET_ACCESS_KEY: '',
    });
    try {
      const client = createClient(freshApp);
      const login = await client.post('/api/auth/login').send(ADMIN).expect(200);
      const auth = `Bearer ${login.body.accessToken}`;
      const settings = '/api/settings/storage';
      const config = {
        endpoint: s3.url,
        region: s3.env.STORAGE_S3_REGION,
        bucket: s3.env.STORAGE_S3_BUCKET,
        accessKeyId: s3.env.STORAGE_S3_ACCESS_KEY_ID,
        secretAccessKey: s3.env.STORAGE_S3_SECRET_ACCESS_KEY,
      };

      const initial = await client.get(settings).set('Authorization', auth).expect(200);
      expect(initial.body).toEqual({
        endpoint: config.endpoint,
        region: config.region,
        bucket: '',
        configured: false,
      });
      await client
        .put(settings)
        .set('Authorization', auth)
        .send({ ...config, bucket: '' })
        .expect(400);
      const saved = await client.put(settings).set('Authorization', auth).send(config).expect(200);
      expect(saved.body).toEqual({
        endpoint: config.endpoint,
        region: config.region,
        bucket: config.bucket,
        configured: true,
      });
    } finally {
      await freshApp.close();
    }
  });

  it('Применяет настройки S3 без рестарта только после проверки перенесённых фото', async () => {
    const target = await startFakeS3();
    try {
      const storage = app.get(ManagedS3StorageAdapter);
      const db = app.get(SqliteDatabase);
      const set = await as('admin')
        .post('/api/photo-sets')
        .send({
          section: 'product',
          categoryId: '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6',
          wbFolder: null,
          name: 'Для смены S3',
        })
        .expect(201);
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=',
        'base64',
      );
      await as('admin')
        .post(`/api/photo-sets/${set.body.id}/photos`)
        .attach('files', png, 'a.png')
        .expect(201);
      const row = db.prepare('SELECT storage_key FROM photos WHERE set_id = ?').get(set.body.id)!;
      const key = String(row.storage_key);
      const config = {
        endpoint: target.url,
        region: target.env.STORAGE_S3_REGION,
        bucket: target.env.STORAGE_S3_BUCKET,
        accessKeyId: target.env.STORAGE_S3_ACCESS_KEY_ID,
        secretAccessKey: 'runtime-secret',
      };
      await as('admin').put('/api/settings/storage').send(config).expect(409);
      expect(db.prepare('SELECT encrypted FROM s3_settings').get()).toBeUndefined();
      expect((await as('admin').get('/api/settings/storage')).body.endpoint).toBe(s3.url);

      target.objects.set(key, s3.objects.get(key)!);
      await as('admin')
        .put('/api/settings/storage')
        .send({ ...config, accessKeyId: 'wrong' })
        .expect(502);
      expect((await storage.describe()).endpoint).toBe(s3.url);
      const changed = await as('admin').put('/api/settings/storage').send(config).expect(200);
      expect(changed.body).toEqual({
        endpoint: target.url,
        bucket: config.bucket,
        region: config.region,
        configured: true,
      });
      const stored = String(db.prepare('SELECT encrypted FROM s3_settings').get()?.encrypted);
      expect(stored).toMatch(/^v1:/);
      expect(stored).not.toContain(config.secretAccessKey);
      expect([...target.objects.keys()]).toEqual([key]);
      await storage.put('new/photo.png', png, 'image/png');
      expect(target.objects.get('new/photo.png')?.body).toEqual(png);
      expect(s3.objects.has('new/photo.png')).toBe(false);

      const restarted = new ManagedS3StorageAdapter(
        app.get<IValidatedConfigPort>(VALIDATED_CONFIG_PORT),
        app.get<ISecretCipherPort>(SECRET_CIPHER_PORT),
        db,
        app.get(StorageActivityService),
      );
      try {
        expect(await restarted.describe()).toEqual(changed.body);
      } finally {
        restarted.onModuleDestroy();
      }
    } finally {
      await target.close();
    }
  });

  it('Сохраняет только хэш пароля и завершает все сессии администратора', async () => {
    const another = await createClient(app).post('/api/auth/login').send(ADMIN).expect(200);
    const newPassword = 'BrandNewPassword1!';
    const update = (currentPassword: string, password: string, confirmPassword = password) =>
      as('admin').put('/api/settings/password').send({
        currentPassword,
        newPassword: password,
        confirmPassword,
      });

    await update(ADMIN.password, 'short1').expect(400);
    await update(ADMIN.password, 'NoDigitsInThisPassword').expect(400);
    await update(ADMIN.password, 'BrandNewПароль1!').expect(400);
    await update(ADMIN.password, 'BrandNewPassword1! ').expect(400);
    await update(ADMIN.password, 'BrandNewPassword1!\n').expect(400);
    await update(ADMIN.password, newPassword, 'DifferentPassword2').expect(400);
    await update('wrong-password', newPassword).expect(400);
    await update(ADMIN.password, newPassword).expect(204);

    const row = app
      .get(SqliteDatabase)
      .prepare('SELECT password_hash FROM admin_credentials WHERE login = ?')
      .get(ADMIN.login)!;
    expect(String(row.password_hash)).toMatch(/^scrypt\$/);
    expect(String(row.password_hash)).not.toContain(newPassword);
    expect(
      await new ScryptPasswordHasherAdapter().verify(newPassword, String(row.password_hash)),
    ).toBe(true);
    await as('admin').get('/api/auth/me').expect(401);
    await createClient(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${another.body.accessToken}`)
      .expect(401);
    await createClient(app)
      .post('/api/auth/refresh')
      .set('Cookie', another.headers['set-cookie'])
      .expect(401);
    await as('maria').get('/api/auth/me').expect(200);
    await createClient(app).post('/api/auth/login').send(ADMIN).expect(401);
    const login = await createClient(app)
      .post('/api/auth/login')
      .send({ ...ADMIN, password: newPassword })
      .expect(200);
    await createClient(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
  });
});
