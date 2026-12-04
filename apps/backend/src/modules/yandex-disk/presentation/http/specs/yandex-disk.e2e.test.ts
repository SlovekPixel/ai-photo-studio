import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { PhotoSetType, ResultRunDetailsType } from 'types/gallery';
import type { CreatedInviteType } from 'types/users';
import type { DiskUploadsListType, DiskUploadType } from 'types/yandex-disk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { toDiskLayoutDate } from '~/modules/yandex-disk/domain/rules/disk-path.rule';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import {
  FAKE_DISK_TOKEN,
  type FakeYandexDiskType,
  startFakeYandexDisk,
} from '~/modules/yandex-disk/specs/fake-yandex-disk-server';
import { createClient, createTestAppWithEnv } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';
const MISSING_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
/** Подкатегория «Джинсы» — её заводит миграция. */
const SOURCE = 'Исходные фото товара/Джинсы/Осень';
const REFERENCE = 'Исходный контент для WB/Поло/Воронки/Лето';
const datedFolder = () => `${toDiskLayoutDate(new Date())}/Осень`;
const JEANS_ID = '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6';

const png = (text: string) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(text)]);

describe('Yandex Disk API (e2e)', () => {
  let app: NestExpressApplication;
  let s3: FakeS3Type;
  let disk: FakeYandexDiskType;
  const tokens = { admin: '', maria: '' };
  const ips = { admin: '10.9.0.1', maria: '10.9.0.2' } as const;
  let setId: string;
  let runId: string;
  let files: ResultRunDetailsType['files'];

  const as = (who: keyof typeof tokens) => {
    const http = createClient(app, ips[who]);
    const auth = `Bearer ${tokens[who]}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
    };
  };

  const fileId = (name: string) => files.find((file) => file.name === name)!.id;

  /** Выгрузка до конца: фото уходят в фоне, итог — в списке выгрузок. */
  const uploadAndWait = async (body: Record<string, unknown>) => {
    const response = await as('maria').post('/api/yandex-disk/uploads').send(body).expect(201);
    const started = response.body as DiskUploadType;
    await app.get(DiskUploadRunnerService).waitFor(started.id);

    const { items } = (await as('maria').get('/api/yandex-disk/uploads').expect(200))
      .body as DiskUploadsListType;

    return { started, finished: items.find(({ id }) => id === started.id)! };
  };

  beforeAll(async () => {
    s3 = await startFakeS3();
    disk = await startFakeYandexDisk();
    app = await createTestAppWithEnv({ ...s3.env, ...disk.env });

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

    // генерация с результатами — в корне папки и в подпапке, как у адаптива воронки
    setId = (
      (
        await as('admin')
          .post('/api/photo-sets')
          .send({ section: 'product', categoryId: JEANS_ID, wbFolder: null, name: 'Осень' })
          .expect(201)
      ).body as PhotoSetType
    ).id;
    runId = randomUUID();
    await app.get(CreateResultRunUseCase).execute({
      runId,
      name: 'admin_19.11.2026_1763551234',
      setId,
      workflow: 'gpt-funnel-adaptive',
      ownerId: 'admin',
      ownerLogin: 'admin',
      startedAt: new Date(),
    });
    await app.get(SaveResultFileUseCase).execute(runId, 'a.png', png('a'), REFERENCE, SOURCE);
    await app
      .get(SaveResultFileUseCase)
      .execute(runId, 'Кадр 1/Кадр 1_00001_.png', png('кадр'), REFERENCE, SOURCE);
    await app.get(SaveResultFileUseCase).execute(runId, 'b.png', png('b'), REFERENCE, SOURCE);
    files = (
      (await as('admin').get(`/api/photo-sets/${setId}/runs/${runId}`).expect(200))
        .body as ResultRunDetailsType
    ).files;
  });

  afterAll(async () => {
    await app.close();
    await disk.close();
    await s3.close();
  });

  it('Должен пускать к выгрузке только вошедших', async () => {
    const requests = [
      createClient(app).get('/api/yandex-disk/status'),
      createClient(app).get('/api/yandex-disk/uploads'),
      createClient(app).post('/api/yandex-disk/uploads').send({ setId, runId, folder: 'Обложки' }),
    ];

    for (const response of await Promise.all(requests)) expect(response.status).toBe(401);
  });

  it('Должен показывать, что Диск подключён', async () => {
    const response = await as('maria').get('/api/yandex-disk/status');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ configured: true });
  });

  it('Выгружает адаптив в папку даты и артикула из второго набора', async () => {
    const { started, finished } = await uploadAndWait({
      setId,
      runId,
      fileIds: [fileId('a.png'), fileId('Кадр 1/Кадр 1_00001_.png')],
    });

    expect(started).toMatchObject({
      folder: datedFolder(),
      path: `ai_photo_studio/${datedFolder()}`,
      url: `https://disk.yandex.ru/client/disk/ai_photo_studio/${datedFolder().split('/').map(encodeURIComponent).join('/')}`,
      status: 'queued',
      total: 2,
      uploaded: 0,
    });
    expect(finished).toMatchObject({
      status: 'done',
      total: 2,
      uploaded: 2,
      failed: 0,
      failures: [],
      error: null,
      finishedAt: expect.any(String),
    });
    expect(disk.files.get(`ai_photo_studio/${datedFolder()}/a.png`)).toEqual(png('a'));
    expect(disk.files.get(`ai_photo_studio/${datedFolder()}/Кадр 1_00001_.png`)).toEqual(
      png('кадр'),
    );
    expect(disk.files.has(`ai_photo_studio/${datedFolder()}/b.png`)).toBe(false);
  });

  it('Должен добавлять в существующую папку, а повторы класть рядом с номером', async () => {
    const { finished } = await uploadAndWait({ setId, runId });

    expect(finished).toMatchObject({ status: 'done', total: 3, uploaded: 3 });
    expect([...disk.files.keys()].filter((path) => path.includes(datedFolder())).sort()).toEqual([
      `ai_photo_studio/${datedFolder()}/a (1).png`,
      `ai_photo_studio/${datedFolder()}/a.png`,
      `ai_photo_studio/${datedFolder()}/b.png`,
      `ai_photo_studio/${datedFolder()}/Кадр 1_00001_ (1).png`,
      `ai_photo_studio/${datedFolder()}/Кадр 1_00001_.png`,
    ]);
  });

  it('Должен показывать каждому только его выгрузки', async () => {
    const mine = (await as('maria').get('/api/yandex-disk/uploads')).body as DiskUploadsListType;
    const admins = (await as('admin').get('/api/yandex-disk/uploads')).body as DiskUploadsListType;

    expect(mine.items).toHaveLength(2);
    expect(admins.items).toEqual([]);
  });

  it('Игнорирует путь от старого клиента и определяет папку на сервере', async () => {
    const { started, finished } = await uploadAndWait({ setId, runId, folder: '../другая' });
    expect(started.folder).toBe(datedFolder());
    expect(finished.uploaded).toBe(3);
  });

  it('Должен отвечать 404 на генерацию, которой нет в наборе', async () => {
    const response = await as('maria')
      .post('/api/yandex-disk/uploads')
      .send({ setId, runId: MISSING_ID, folder: 'Обложки' });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Генерация не найдена в наборе');
  });

  it('Должен сразу объяснять, что Диск не принял токен, и не начинать выгрузку', async () => {
    disk.state.token = 'новый-токен';

    try {
      const response = await as('maria')
        .post('/api/yandex-disk/uploads')
        .send({ setId, runId, folder: 'Другая' });

      expect(response.status).toBe(503);
      expect(response.body.message).toBe('Яндекс Диск не принял токен');
      expect(response.body.details).toContain('«Настройках»');
    } finally {
      disk.state.token = FAKE_DISK_TOKEN;
    }
    const { items } = (await as('maria').get('/api/yandex-disk/uploads'))
      .body as DiskUploadsListType;
    expect(items.map(({ folder }) => folder)).not.toContain('Другая');
  });
});
