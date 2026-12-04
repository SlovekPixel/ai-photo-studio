import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { PhotoSetType, ResultRunArchiveTicketType, ResultRunDetailsType } from 'types/gallery';
import type { DiskUploadsListType, DiskUploadType } from 'types/yandex-disk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { toDiskLayoutDate } from '~/modules/yandex-disk/domain/rules/disk-path.rule';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import {
  type FakeYandexDiskType,
  startFakeYandexDisk,
} from '~/modules/yandex-disk/specs/fake-yandex-disk-server';
import { createClient, createTestAppWithEnv } from '~/shared/test-utils/create-test-app';
import { readZip } from '~/shared/test-utils/read-zip';

const ADMIN = { login: 'admin', password: 'admin' };
const MISSING_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
/** Подкатегория «Джинсы» — её заводит миграция. */
const JEANS_ID = '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6';

const png = (text: string) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(text)]);

/** Выбранные результаты разных генераций: общий архив и выгрузка на Яндекс Диск одним разом. */
describe('Results of several generations (e2e)', () => {
  let app: NestExpressApplication;
  let s3: FakeS3Type;
  let disk: FakeYandexDiskType;
  let token = '';
  const ip = '10.12.0.1';
  /** Файлы двух генераций по путям. */
  const fileIds: Record<string, string> = {};

  const as = () => {
    const http = createClient(app, ip);

    return {
      get: (url: string) => http.get(url).set('Authorization', `Bearer ${token}`),
      post: (url: string) => http.post(url).set('Authorization', `Bearer ${token}`),
    };
  };

  /** Файл ответом — как буфер. */
  const download = (url: string) =>
    createClient(app, ip)
      .get(url)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

  const createRun = async (
    setId: string,
    name: string,
    sourceFolder: string,
    files: Record<string, string>,
  ) => {
    const runId = randomUUID();
    await app.get(CreateResultRunUseCase).execute({
      runId,
      name,
      setId,
      workflow: 'gpt-covers',
      ownerId: 'admin',
      ownerLogin: 'admin',
      startedAt: new Date(),
    });
    for (const [path, text] of Object.entries(files))
      await app.get(SaveResultFileUseCase).execute(runId, path, png(text), sourceFolder);

    const details = (await as().get(`/api/photo-sets/${setId}/runs/${runId}`).expect(200))
      .body as ResultRunDetailsType;
    for (const file of details.files) fileIds[`${name}/${file.name}`] = file.id;
  };

  beforeAll(async () => {
    s3 = await startFakeS3();
    disk = await startFakeYandexDisk();
    app = await createTestAppWithEnv({ ...s3.env, ...disk.env });
    token = (await createClient(app, ip).post('/api/auth/login').send(ADMIN)).body.accessToken;

    const set = (
      await as()
        .post('/api/photo-sets')
        .send({ section: 'product', categoryId: JEANS_ID, wbFolder: null, name: 'Осень' })
        .expect(201)
    ).body as PhotoSetType;
    await createRun(set.id, 'admin_19.11.2026_1', 'Исходные фото товара/Джинсы/PK-001', {
      'a.png': 'первая a',
      'b.png': 'первая b',
    });
    await createRun(set.id, 'admin_19.11.2026_2', 'Исходный контент для WB/Поло/Обложки/Лето', {
      'a.png': 'вторая a',
    });
  });

  afterAll(async () => {
    await app.close();
    await disk.close();
    await s3.close();
  });

  const ticketFor = async (ids: string[]) =>
    (
      (await as().post('/api/results/archive-ticket').send({ fileIds: ids }).expect(201))
        .body as ResultRunArchiveTicketType
    ).ticket;

  it('Должен собирать выбранные результаты разных генераций в один архив — по папке на генерацию', async () => {
    const ticket = await ticketFor([
      fileIds['admin_19.11.2026_1/a.png']!,
      fileIds['admin_19.11.2026_2/a.png']!,
    ]);

    const response = await download(`/api/results/archive?ticket=${encodeURIComponent(ticket)}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-disposition']).toContain(
      encodeURIComponent('Результаты генераций.zip'),
    );
    const files = await readZip(response.body as Buffer);
    expect(files.map(({ name }) => name).sort()).toEqual([
      'admin_19.11.2026_1/a.png',
      'admin_19.11.2026_2/a.png',
    ]);
    expect(files.find(({ name }) => name.endsWith('_2/a.png'))?.data).toEqual(png('вторая a'));

    // пропуск одноразовый
    expect(
      (await download(`/api/results/archive?ticket=${encodeURIComponent(ticket)}`)).status,
    ).toBe(404);
  });

  it('Должен из одной генерации собирать архив как у неё самой', async () => {
    const ticket = await ticketFor([
      fileIds['admin_19.11.2026_1/a.png']!,
      fileIds['admin_19.11.2026_1/b.png']!,
    ]);

    const response = await download(`/api/results/archive?ticket=${encodeURIComponent(ticket)}`);

    expect(response.headers['content-disposition']).toContain('admin_19.11.2026_1.zip');
    expect((await readZip(response.body as Buffer)).map(({ name }) => name).sort()).toEqual([
      'a.png',
      'b.png',
    ]);
  });

  it('Должен отвечать 404, если выбранного результата нет, и 401 без входа', async () => {
    const missing = await as()
      .post('/api/results/archive-ticket')
      .send({ fileIds: [fileIds['admin_19.11.2026_1/a.png'], MISSING_ID] });
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('Результат не найден');

    const anonymous = await createClient(app)
      .post('/api/results/archive-ticket')
      .send({ fileIds: [MISSING_ID] });
    expect(anonymous.status).toBe(401);
  });

  it('Предпросмотр возвращает уникальные папки смешанной выборки без запуска выгрузки', async () => {
    const response = await as()
      .post('/api/yandex-disk/uploads/preview')
      .send({ fileIds: Object.values(fileIds) })
      .expect(200);
    expect(response.body).toEqual({
      count: 3,
      folders: [
        `ai_photo_studio/${toDiskLayoutDate(new Date())}/PK-001`,
        `ai_photo_studio/${toDiskLayoutDate(new Date())}/Лето`,
      ],
    });
    expect((await as().get('/api/yandex-disk/uploads')).body.items).toEqual([]);
  });

  it('Должен выгружать на Яндекс Диск выбранные результаты разных генераций одной выгрузкой', async () => {
    const started = (
      await as()
        .post('/api/yandex-disk/uploads')
        .send({
          fileIds: [fileIds['admin_19.11.2026_1/a.png'], fileIds['admin_19.11.2026_2/a.png']],
        })
        .expect(201)
    ).body as DiskUploadType;
    await app.get(DiskUploadRunnerService).waitFor(started.id);

    const { items } = (await as().get('/api/yandex-disk/uploads').expect(200))
      .body as DiskUploadsListType;
    expect(items.find(({ id }) => id === started.id)).toMatchObject({
      status: 'done',
      total: 2,
      uploaded: 2,
    });
    expect(started.path).toBe(`ai_photo_studio/${toDiskLayoutDate(new Date())}`);
    expect(disk.files.get(`ai_photo_studio/${toDiskLayoutDate(new Date())}/PK-001/a.png`)).toEqual(
      png('первая a'),
    );
    expect(disk.files.get(`ai_photo_studio/${toDiskLayoutDate(new Date())}/Лето/a.png`)).toEqual(
      png('вторая a'),
    );
  });

  it('Должен требовать генерацию или выбранные результаты', async () => {
    const response = await as().post('/api/yandex-disk/uploads').send({ folder: 'Пусто' });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('Укажите генерацию');
  });
});
