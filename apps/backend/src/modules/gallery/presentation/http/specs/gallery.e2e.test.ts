import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CREATIVE_FUNNEL_RESULTS_SET_ID, PHOTO_UPLOAD_BATCH_MAX_FILES } from 'constants/gallery';
import sharp from 'sharp';
import type {
  CategoryType,
  PhotoDeletionResultType,
  PhotoSetLocationType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotosUploadResultType,
  ResultRunArchiveTicketType,
  ResultRunDetailsType,
  StorageUsageType,
} from 'types/gallery';
import type { CreatedInviteType } from 'types/users';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { GenerationScenariosService } from '~/modules/generations/application/services/generation-scenarios.service';
import {
  createClient,
  createTestApp,
  createTestAppWithEnv,
} from '~/shared/test-utils/create-test-app';
import { readZip } from '~/shared/test-utils/read-zip';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('png'),
]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpeg')]);

/** Подкатегория «Джинсы» — её заводит миграция. */
const JEANS_ID = '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6';
const JEANS = { section: 'product', categoryId: JEANS_ID, wbFolder: null } as const;
/** Папка артикулов джинсов в бакете. */
const PRODUCT = 'Исходные фото товара/Джинсы';

describe('Gallery API (e2e)', () => {
  let app: NestExpressApplication;
  let s3: FakeS3Type;
  const tokens: Record<'admin' | 'maria' | 'ivan', string> = { admin: '', maria: '', ivan: '' };
  const ips = { admin: '10.8.0.1', maria: '10.8.0.2', ivan: '10.8.0.3' } as const;

  const as = (who: keyof typeof tokens) => {
    const http = createClient(app, ips[who]);
    const auth = `Bearer ${tokens[who]}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
      patch: (url: string) => http.patch(url).set('Authorization', auth),
      delete: (url: string) => http.delete(url).set('Authorization', auth),
    };
  };

  const register = async (login: 'maria' | 'ivan') => {
    const { token } = (await as('admin').post('/api/invites').send({ login, description: login }))
      .body as CreatedInviteType;
    await createClient(app)
      .post('/api/registration')
      .send({ token, password: PASSWORD, passwordConfirm: PASSWORD });

    tokens[login] = (
      await createClient(app, ips[login])
        .post('/api/auth/login')
        .send({ login, password: PASSWORD })
    ).body.accessToken;
  };

  /** Файл ответом — как буфер. */
  const download = (request: ReturnType<ReturnType<typeof createClient>['get']>) =>
    request.buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });

  /** Наборы заводит администратор; по умолчанию — артикул в «Исходные фото товара / Джинсы». */
  const createSet = async (name: string, location: Partial<PhotoSetLocationType> = {}) =>
    (
      await as('admin')
        .post('/api/photo-sets')
        .send({ ...JEANS, ...location, name })
        .expect(201)
    ).body as PhotoSetType;

  const upload = async (setId: string, files: [Buffer, string][]) => {
    let request = as('admin').post(`/api/photo-sets/${setId}/photos`);
    for (const [data, name] of files) request = request.attach('files', data, name);

    return ((await request.expect(201)).body as PhotosUploadResultType).uploaded;
  };

  const userIdOf = async (who: keyof typeof tokens) =>
    ((await as(who).get('/api/auth/me')).body as { id: string }).id;

  beforeAll(async () => {
    s3 = await startFakeS3();
    app = await createTestAppWithEnv(s3.env);

    tokens.admin = (
      await createClient(app, ips.admin).post('/api/auth/login').send(ADMIN)
    ).body.accessToken;
    await register('maria');
    await register('ivan');
  });

  afterAll(async () => {
    await app.close();
    await s3.close();
  });

  it('Должен пускать к галерее только вошедших', async () => {
    const id = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
    const requests = [
      createClient(app).get('/api/photo-sets'),
      createClient(app).get('/api/photo-sets/usage'),
      createClient(app).post('/api/photo-sets').send({ name: 'Осень' }),
      createClient(app).get(`/api/photo-sets/${id}`),
      createClient(app).patch(`/api/photo-sets/${id}`).send({ name: 'Зима' }),
      createClient(app).post(`/api/photo-sets/${id}/photos`).attach('files', PNG, 'a.png'),
      createClient(app).get(`/api/photo-sets/${id}/photos/${id}`),
      createClient(app)
        .post(`/api/photo-sets/${id}/photos/delete`)
        .send({ photoIds: [id] }),
      createClient(app).post('/api/photo-set-categories').send({ name: 'Шорты' }),
      createClient(app).patch(`/api/photo-set-categories/${id}`).send({ name: 'Шорты' }),
      createClient(app).delete(`/api/photo-set-categories/${id}`),
      createClient(app).post(`/api/photo-sets/${id}/runs/${id}/archive-ticket`).send({}),
      createClient(app).delete(`/api/photo-sets/${id}`),
    ];

    for (const response of await Promise.all(requests)) expect(response.status).toBe(401);
  });

  it('Должен создавать набор в папке галереи с уникальным в ней названием', async () => {
    const set = await createSet('Лето 2026');

    expect(set).toMatchObject({
      name: 'Лето 2026',
      ...JEANS,
      path: ['Исходные фото товара', 'Джинсы', 'Лето 2026'],
      ownerLogin: 'admin',
      canManage: true,
      photosCount: 0,
      totalBytes: 0,
    });

    const duplicate = await as('admin')
      .post('/api/photo-sets')
      .send({ ...JEANS, name: '  лето 2026 ' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.message).toBe('В этой папке уже есть набор с таким названием');
    // остальные только смотрят
    expect(
      (
        await as('maria')
          .post('/api/photo-sets')
          .send({ ...JEANS, name: 'Своё' })
      ).status,
    ).toBe(403);
  });

  it('Должен класть контент WB в «Воронки» и «Обложки» подкатегории — в бакете тем же путём', async () => {
    const covers = await createSet('Лето 2026', { section: 'wb', wbFolder: 'covers' });
    await upload(covers.id, [[PNG, 'cover.png']]);

    expect(covers.path).toEqual(['Исходный контент для WB', 'Джинсы', 'Обложки', 'Лето 2026']);
    expect(s3.objects.has('Исходный контент для WB/Джинсы/Обложки/Лето 2026/cover.png')).toBe(true);
    // в фото товара папок WB нет, а в контенте WB без них нельзя
    for (const location of [
      { section: 'wb', wbFolder: null },
      { section: 'product', wbFolder: 'funnels' },
    ])
      expect(
        (
          await as('admin')
            .post('/api/photo-sets')
            .send({ ...JEANS, ...location, name: 'X' })
        ).status,
      ).toBe(400);
  });

  describe('Подкатегории', () => {
    const categories = async () =>
      ((await as('ivan').get('/api/photo-sets')).body as PhotoSetsListType).categories;

    it('Должен показывать заведённые подкатегории всем и менять их только администратору', async () => {
      expect((await categories()).map(({ name }) => name)).toEqual(
        expect.arrayContaining(['Водолазки', 'Джинсы', 'Поло']),
      );

      expect(
        (await as('maria').post('/api/photo-set-categories').send({ name: 'Шорты' })).status,
      ).toBe(403);
      const shorts = (
        await as('admin').post('/api/photo-set-categories').send({ name: 'Шорты' }).expect(201)
      ).body as CategoryType;
      expect(shorts).toMatchObject({ name: 'Шорты', setsCount: 0 });
      const duplicate = await as('admin').post('/api/photo-set-categories').send({ name: 'шорты' });
      expect(duplicate.status).toBe(409);

      await as('admin')
        .patch(`/api/photo-set-categories/${shorts.id}`)
        .send({ name: 'Шорты летние' })
        .expect(200);
      expect((await categories()).find(({ id }) => id === shorts.id)?.name).toBe('Шорты летние');

      await as('admin').delete(`/api/photo-set-categories/${shorts.id}`).expect(204);
      expect((await categories()).some(({ id }) => id === shorts.id)).toBe(false);
    });

    it('Должен не удалять подкатегорию, в которой есть наборы', async () => {
      const skirts = (
        await as('admin').post('/api/photo-set-categories').send({ name: 'Юбки' }).expect(201)
      ).body as CategoryType;
      await createSet('Весна', { categoryId: skirts.id, section: 'wb', wbFolder: 'funnels' });

      const response = await as('admin').delete(`/api/photo-set-categories/${skirts.id}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('В подкатегории есть наборы');
    });
  });

  it('Должен считать занятое место по фото наборов и файлам генераций из 40 ГБ', async () => {
    const usageNow = async () =>
      (await as('ivan').get('/api/photo-sets/usage').expect(200)).body as StorageUsageType;
    const before = await usageNow();
    expect(before.limitBytes).toBe(40 * 1024 ** 3);

    const set = await createSet('Место');
    await upload(set.id, [[JPEG, 'a.jpg']]);
    const afterUpload = await usageNow();
    expect(afterUpload.usedBytes).toBe(before.usedBytes + JPEG.length);

    // результаты генераций занимают то же место
    const runId = randomUUID();
    await app.get(CreateResultRunUseCase).execute({
      runId,
      name: 'Тест',
      setId: set.id,
      workflow: 'gpt-covers',
      ownerId: await userIdOf('maria'),
      ownerLogin: 'maria',
      startedAt: new Date(),
    });
    await app.get(SaveResultFileUseCase).execute(runId, 'r.png', PNG);
    expect((await usageNow()).usedBytes).toBe(afterUpload.usedBytes + PNG.length);
    // то же число, что в списке наборов
    expect(((await as('maria').get('/api/photo-sets')).body as PhotoSetsListType).usage).toEqual(
      await usageNow(),
    );

    // удалили набор — место освободилось вместе с его генерациями
    await as('admin').delete(`/api/photo-sets/${set.id}`).expect(204);
    expect(await usageNow()).toEqual(before);
  });

  it.each(['../evil', 'a/b', 'CON', 'точка.в.конце', ' ', 'x'.repeat(65)])(
    'Должен отклонять название «%s»: оно станет именем папки',
    async (name) => {
      const response = await as('admin')
        .post('/api/photo-sets')
        .send({ ...JEANS, name });

      expect(response.status).toBe(400);
    },
  );

  it('Должен загружать фото с кириллическими именами и перечислять не-фото', async () => {
    const set = await createSet('Осень');

    const response = await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', PNG, 'b.png')
      .attach('files', JPEG, 'Фото 1.jpg')
      .attach('files', Buffer.from('текст'), 'notes.txt')
      .attach('files', Buffer.from('<svg onload="alert(1)"/>'), 'fake.jpg');
    const result = response.body as PhotosUploadResultType;

    expect(response.status).toBe(201);
    expect(result.uploaded.map(({ name }) => name)).toEqual(['b.png', 'Фото 1.jpg']);
    expect(result.rejected).toEqual([
      { name: 'notes.txt', reason: 'Расширение не .png, .jpg, .jpeg или .webp' },
      { name: 'fake.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' },
    ]);
    expect(result.set).toMatchObject({ photosCount: 2, totalBytes: PNG.length + JPEG.length });
    expect(s3.objects.get(`${PRODUCT}/Осень/Фото 1.jpg`)).toEqual({
      body: JPEG,
      contentType: 'image/jpeg',
    });

    // повторная загрузка того же файла не дублирует его
    const again = await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', PNG, 'B.PNG');
    expect(again.body.uploaded).toEqual([]);
    expect(again.body.rejected).toEqual([
      { name: 'B.PNG', reason: 'В наборе уже есть файл с таким именем' },
    ]);
  });

  it('Должен показывать наборы и фото всем вошедшим, а менять — только администратору', async () => {
    const set = await createSet('Зима');
    await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', JPEG, 'z.jpg')
      .attach('files', PNG, 'a.png')
      .expect(201);

    const list = (await as('ivan').get('/api/photo-sets').expect(200)).body as PhotoSetsListType;
    expect(list.items.find(({ id }) => id === set.id)).toMatchObject({
      ownerLogin: 'admin',
      canManage: false,
      photosCount: 2,
    });
    expect(list.usage.usedBytes).toBe(list.items.reduce((sum, item) => sum + item.totalBytes, 0));
    expect(list.usage.limitBytes).toBe(40 * 1024 ** 3);
    expect(list.storageConfigured).toBe(true);

    const details = (await as('ivan').get(`/api/photo-sets/${set.id}`).expect(200))
      .body as PhotoSetDetailsType;
    expect(details.photos.map(({ name }) => name)).toEqual(['a.png', 'z.jpg']);

    const file = await as('ivan')
      .get(`/api/photo-sets/${set.id}/photos/${details.photos[0]!.id}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['cache-control']).toBe('private, max-age=86400, immutable');
    expect(file.headers.vary?.split(/,\s*/)).toContain('Authorization');
    expect(file.body).toEqual(PNG);

    for (const who of ['ivan', 'maria'] as const) {
      const denied = await as(who)
        .post(`/api/photo-sets/${set.id}/photos`)
        .attach('files', PNG, 'c.png');
      expect(denied.status).toBe(403);
      expect((await as(who).delete(`/api/photo-sets/${set.id}`)).status).toBe(403);
    }
  });

  it('Отдаёт уменьшенное превью, повторно использует его и сохраняет оригинал', async () => {
    const set = await createSet('Превью');
    const original = await sharp({
      create: { width: 1800, height: 2400, channels: 3, background: '#d8bd8a' },
    })
      .png()
      .toBuffer();
    const uploaded = await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', original, 'large.png')
      .expect(201);
    const details = uploaded.body as PhotosUploadResultType;
    const path = `/api/photo-sets/${set.id}/photos/${details.uploaded[0]!.id}`;
    const read = vi.spyOn(app.get<IFileStoragePort>(FILE_STORAGE_PORT), 'read');

    try {
      await createClient(app).get(`${path}?preview=1`).expect(401);
      const preview = await download(as('maria').get(`${path}?preview=1`)).expect(200);
      expect(preview.headers['content-type']).toBe('image/webp');
      expect(preview.headers.vary?.split(/,\s*/)).toContain('Authorization');
      expect(preview.body.length).toBeLessThan(original.length);
      expect(await sharp(preview.body).metadata()).toMatchObject({ width: 360, height: 480 });
      expect((await download(as('ivan').get(`${path}?preview=1`)).expect(200)).body).toEqual(
        preview.body,
      );
      expect(read).toHaveBeenCalledTimes(1);
      expect((await download(as('maria').get(path)).expect(200)).body).toEqual(original);
      expect(read).toHaveBeenCalledTimes(2);
    } finally {
      read.mockRestore();
    }
  });

  it('Должен отклонять фото больше 30 МБ и больше 20 файлов за раз', async () => {
    const set = await createSet('Большие');

    const huge = await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', Buffer.alloc(31 * 1024 * 1024), 'huge.jpg');
    expect(huge.status).toBe(413);
    expect(huge.body.message).toBe('Фото слишком большое');

    let many = as('admin').post(`/api/photo-sets/${set.id}/photos`);
    for (let index = 0; index <= PHOTO_UPLOAD_BATCH_MAX_FILES; index++)
      many = many.attach('files', JPEG, `${index}.jpg`);
    const tooMany = await many;
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toBe('Не удалось принять файлы');

    const empty = await as('admin')
      .post(`/api/photo-sets/${set.id}/photos`)
      .set('Content-Type', 'multipart/form-data; boundary=x')
      .send('--x--\r\n');
    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe('Не выбрано ни одного файла');
  });

  it('Должен удалять набор вместе с папкой', async () => {
    const set = await createSet('Удаляемый');
    const { uploaded } = (
      await as('admin')
        .post(`/api/photo-sets/${set.id}/photos`)
        .attach('files', JPEG, 'a.jpg')
        .expect(201)
    ).body as PhotosUploadResultType;

    await as('admin').delete(`/api/photo-sets/${set.id}`).expect(204);

    expect([...s3.objects.keys()].some((key) => key.startsWith(`${PRODUCT}/Удаляемый/`))).toBe(
      false,
    );
    expect((await as('maria').get(`/api/photo-sets/${set.id}`)).status).toBe(404);
    expect(
      (await as('maria').get(`/api/photo-sets/${set.id}/photos/${uploaded[0]!.id}`)).status,
    ).toBe(404);
    // название снова свободно
    await createSet('Удаляемый');
  });

  describe('Переименование набора', () => {
    it('Должен переименовывать артикул только администратору, не перенося файлы', async () => {
      const set = await createSet('Черновик');
      const [photo] = await upload(set.id, [[JPEG, 'a.jpg']]);

      const forbidden = await as('maria')
        .patch(`/api/photo-sets/${set.id}`)
        .send({ name: 'Чужой' });
      expect(forbidden.status).toBe(403);

      const renamed = (
        await as('admin')
          .patch(`/api/photo-sets/${set.id}`)
          .send({ name: ' Чистовик ' })
          .expect(200)
      ).body as PhotoSetType;
      expect(renamed).toMatchObject({ id: set.id, name: 'Чистовик', photosCount: 1 });
      await as('admin').patch(`/api/photo-sets/${set.id}`).send({ name: 'Чистовик 2' }).expect(200);

      // файл на месте и открывается по-прежнему
      expect(s3.objects.has(`${PRODUCT}/Черновик/a.jpg`)).toBe(true);
      await as('maria').get(`/api/photo-sets/${set.id}/photos/${photo!.id}`).expect(200);
      expect(((await as('ivan').get('/api/photo-sets')).body as PhotoSetsListType).items).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: set.id, name: 'Чистовик 2' })]),
      );
    });

    it('Должен не отдавать занятое название и проверять его, как при создании', async () => {
      const first = await createSet('Первый');
      await createSet('Второй');

      const taken = await as('admin').patch(`/api/photo-sets/${first.id}`).send({ name: 'второй' });
      expect(taken.status).toBe(409);
      expect(taken.body.message).toBe('В этой папке уже есть набор с таким названием');
      expect(
        (await as('admin').patch(`/api/photo-sets/${first.id}`).send({ name: 'a/b' })).status,
      ).toBe(400);
      // своё же название в другом регистре — можно
      await as('admin').patch(`/api/photo-sets/${first.id}`).send({ name: 'ПЕРВЫЙ' }).expect(200);
    });

    it('Должен класть новый набор со старым названием в свою папку, а не в папку переименованного', async () => {
      const old = await createSet('Папка');
      await upload(old.id, [[JPEG, 'a.jpg']]);
      await as('admin')
        .patch(`/api/photo-sets/${old.id}`)
        .send({ name: 'Папка старая' })
        .expect(200);

      const fresh = await createSet('Папка');
      await upload(fresh.id, [[PNG, 'a.jpg']]);
      await as('admin').delete(`/api/photo-sets/${fresh.id}`).expect(204);

      // новый набор писал в …/Папка_2 и удалился вместе с ней — файл старого цел
      expect(s3.objects.get(`${PRODUCT}/Папка/a.jpg`)?.body).toEqual(JPEG);
      expect([...s3.objects.keys()].some((key) => key.startsWith(`${PRODUCT}/Папка_2/`))).toBe(
        false,
      );
      expect(
        ((await as('maria').get(`/api/photo-sets/${old.id}`)).body as PhotoSetDetailsType)
          .photosCount,
      ).toBe(1);
    });
  });

  describe('Удаление отобранных фото', () => {
    it('Должен удалять отобранные фото вместе с файлами — только администратору', async () => {
      const set = await createSet('Удаление фото');
      const [first, second, third] = await upload(set.id, [
        [JPEG, 'Кадр 1.jpg'],
        [PNG, 'b.png'],
        [JPEG, 'c.jpg'],
      ]);
      const deletePhotos = (who: keyof typeof tokens, photoIds: string[]) =>
        as(who).post(`/api/photo-sets/${set.id}/photos/delete`).send({ photoIds });

      expect((await deletePhotos('maria', [first!.id])).status).toBe(403);
      expect((await deletePhotos('admin', [])).status).toBe(400);

      const result = (await deletePhotos('admin', [first!.id, third!.id]).expect(200))
        .body as PhotoDeletionResultType;
      expect(result.set).toMatchObject({ id: set.id, photosCount: 1, totalBytes: PNG.length });
      expect(result.usage.usedBytes).toBeGreaterThan(0);
      expect(s3.objects.has(`${PRODUCT}/Удаление фото/Кадр 1.jpg`)).toBe(false);
      expect(s3.objects.has(`${PRODUCT}/Удаление фото/c.jpg`)).toBe(false);
      expect(s3.objects.has(`${PRODUCT}/Удаление фото/b.png`)).toBe(true);

      const details = (await as('ivan').get(`/api/photo-sets/${set.id}`))
        .body as PhotoSetDetailsType;
      expect(details.photos.map(({ id }) => id)).toEqual([second!.id]);
      expect((await as('maria').get(`/api/photo-sets/${set.id}/photos/${first!.id}`)).status).toBe(
        404,
      );
      // уже удалённые пропускаются
      await deletePhotos('admin', [first!.id, second!.id]).expect(200);
    });
  });

  describe('Архив результатов генерации', () => {
    const RESULT_PNG = Buffer.concat([PNG, Buffer.from('-результат')]);

    /** Генерация Марии с результатами — так их сохраняет modules/generations. */
    const createRun = async (setId: string) => {
      const runId = randomUUID();
      const folder = await app.get(CreateResultRunUseCase).execute({
        runId,
        name: 'Тест гипотезы',
        setId,
        workflow: 'gpt-covers',
        ownerId: await userIdOf('maria'),
        ownerLogin: 'maria',
        startedAt: new Date(2026, 10, 1, 14, 5, 7),
      });
      await app.get(SaveResultFileUseCase).execute(runId, 'a.png', RESULT_PNG);
      await app.get(SaveResultFileUseCase).execute(runId, 'Кадр 1/Кадр 1_00001_.jpg', JPEG);

      return { runId, folder };
    };

    const requestTicket = async (setId: string, runId: string, fileIds?: string[]) =>
      (
        await as('ivan')
          .post(`/api/photo-sets/${setId}/runs/${runId}/archive-ticket`)
          .send({ fileIds })
          .expect(201)
      ).body as ResultRunArchiveTicketType;

    const archiveUrl = (setId: string, runId: string, ticket: string) =>
      `/api/photo-sets/${setId}/runs/${runId}/archive?ticket=${ticket}`;

    /** Комментарии журнала о скачанных архивах набора. */
    const downloadLogComments = async (setName: string) =>
      (
        (
          await as('admin').get(
            `/api/logs?search=${encodeURIComponent(`набора «${setName}» скачал`)}`,
          )
        ).body as { items: { comment?: string }[] }
      ).items.map(({ comment }) => comment);

    it('Должен отдавать все результаты одним ZIP по одноразовой ссылке без access-токена', async () => {
      const set = await createSet('Архивный');
      const { runId, folder } = await createRun(set.id);
      // скачать может любой вошедший, не только автор набора
      const { ticket, expiresAt } = await requestTicket(set.id, runId);
      expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(60_000);

      // браузер идёт по ссылке сам: без заголовка Authorization
      const response = await download(createClient(app).get(archiveUrl(set.id, runId, ticket)));

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('application/zip');
      // архив назван по названию генерации
      expect(response.headers['content-disposition']).toBe(
        `attachment; filename*=UTF-8''${encodeURIComponent('Тест гипотезы.zip')}`,
      );
      // размер известен заранее — у браузера честный прогресс
      expect(Number(response.headers['content-length'])).toBe((response.body as Buffer).length);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['x-accel-buffering']).toBe('no');
      const files = await readZip(response.body as Buffer);
      expect(files.map(({ name, data }) => ({ name, data }))).toEqual([
        { name: 'a.png', data: RESULT_PNG },
        { name: 'Кадр 1/Кадр 1_00001_.jpg', data: JPEG },
      ]);

      // по ссылке токена нет — кто скачал, журнал знает из пропуска
      expect(await downloadLogComments('Архивный')).toEqual([
        `Архив генерации «${folder}» набора «Архивный» скачал ivan: результатов 2`,
      ]);

      // ссылка одноразовая
      const reused = await createClient(app).get(archiveUrl(set.id, runId, ticket));
      expect(reused.status).toBe(404);
      expect(reused.body.message).toBe('Ссылка на скачивание недействительна');
    });

    it('Должен класть в архив только выбранные результаты', async () => {
      const set = await createSet('Выборочный архив');
      const { runId } = await createRun(set.id);
      const { files } = (await as('ivan').get(`/api/photo-sets/${set.id}/runs/${runId}`))
        .body as ResultRunDetailsType;
      const picked = files.find(({ name }) => name === 'a.png')!;

      const { ticket } = await requestTicket(set.id, runId, [picked.id]);
      const response = await download(createClient(app).get(archiveUrl(set.id, runId, ticket)));

      expect(response.status).toBe(200);
      expect((await readZip(response.body as Buffer)).map(({ name }) => name)).toEqual(['a.png']);

      const unknown = await as('ivan')
        .post(`/api/photo-sets/${set.id}/runs/${runId}/archive-ticket`)
        .send({ fileIds: [randomUUID()] });
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe('Результат не найден');
    });

    it('Должен разрешать удалить генерацию её автору и администратору, но не автору набора', async () => {
      const set = await createSet('Чужая генерация');
      const { runId } = await createRun(set.id);

      const canDeleteAs = async (who: keyof typeof tokens) =>
        ((await as(who).get(`/api/photo-sets/${set.id}`)).body as PhotoSetDetailsType).runs[0]
          ?.canDelete;

      expect(await canDeleteAs('maria')).toBe(true);
      expect(await canDeleteAs('admin')).toBe(true);
      // генерацию запускала Мария — удаляют её она и администратор, вместе с историей
      expect(await canDeleteAs('ivan')).toBe(false);
      expect((await as('ivan').get(`/api/photo-sets/${set.id}/runs/${runId}`)).body.canDelete).toBe(
        false,
      );
    });

    it('Должен удалять результаты по одному — архив и набор уже без них', async () => {
      const set = await createSet('Отбор результатов');
      const { runId, folder } = await createRun(set.id);
      const { files } = (await as('ivan').get(`/api/photo-sets/${set.id}/runs/${runId}`))
        .body as ResultRunDetailsType;
      const [first, second] = files;
      // HTTP-путь — у генераций (DELETE /api/generations/jobs/:id/results/:fileId): он же отмечает историю
      const maria = { id: await userIdOf('maria'), login: 'maria', isAdmin: false };
      const deleteResult = (fileId: string) =>
        app.get(DeleteResultFileUseCase).execute(set.id, runId, fileId, maria);

      const { result } = await deleteResult(first!.id);
      expect(result.run).toMatchObject({ id: runId, filesCount: 1, totalBytes: JPEG.length });
      expect(result.set).toMatchObject({ id: set.id, runsCount: 1 });
      expect(result.usage.usedBytes).toBeGreaterThan(0);
      expect(s3.objects.has(`${PRODUCT}/Отбор результатов/results/${folder}/a.png`)).toBe(false);
      expect(
        (await as('maria').get(`/api/photo-sets/${set.id}/runs/${runId}/files/${first!.id}`))
          .status,
      ).toBe(404);

      // архив собирается уже без удалённого
      const { ticket } = await requestTicket(set.id, runId);
      const archive = await download(createClient(app).get(archiveUrl(set.id, runId, ticket)));
      expect((await readZip(archive.body as Buffer)).map(({ name }) => name)).toEqual([
        'Кадр 1/Кадр 1_00001_.jpg',
      ]);

      // удалён последний результат — в галерее генерации больше нет
      const last = await deleteResult(second!.id);
      expect(last.result.run.filesCount).toBe(0);
      expect(last.result.set.runsCount).toBe(0);
      expect(
        ((await as('ivan').get(`/api/photo-sets/${set.id}`)).body as PhotoSetDetailsType).runs,
      ).toEqual([]);
    });

    it('Должен не открывать по пропуску чужую генерацию', async () => {
      const set = await createSet('Две генерации');
      const first = await createRun(set.id);
      const second = await createRun(set.id);
      const { ticket } = await requestTicket(set.id, first.runId);

      const response = await createClient(app).get(archiveUrl(set.id, second.runId, ticket));

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Ссылка на скачивание недействительна');
    });

    it('Должен объяснять, почему пропуск не выдан или ссылка без пропуска', async () => {
      const set = await createSet('Без генераций');

      const unknown = await as('ivan')
        .post(`/api/photo-sets/${set.id}/runs/${randomUUID()}/archive-ticket`)
        .send({});
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe('Генерация не найдена в наборе');

      const noTicket = await createClient(app).get(
        `/api/photo-sets/${set.id}/runs/${randomUUID()}/archive`,
      );
      expect(noTicket.status).toBe(400);
    });

    it('Должен обрывать скачивание, а не отдавать неполный архив, если файл пропал из хранилища', async () => {
      const set = await createSet('Битый');
      const { runId, folder } = await createRun(set.id);
      const { ticket } = await requestTicket(set.id, runId);
      s3.objects.delete(`${PRODUCT}/Битый/results/${folder}/Кадр 1/Кадр 1_00001_.jpg`);

      const error = await download(createClient(app).get(archiveUrl(set.id, runId, ticket))).then(
        () => null,
        (caught: unknown) => caught as Error,
      );

      expect(error?.message).toMatch(/aborted|socket hang up|ECONNRESET/);
      // оборванное скачивание не записывается как состоявшееся
      expect(await downloadLogComments('Битый')).toEqual([]);
    });
  });
  it('Должен сохранять результаты креативной воронки без набора в Библиотеке', async () => {
    const library = (await as('maria').get('/api/photo-sets').expect(200))
      .body as PhotoSetsListType;
    expect(library.items.map(({ id }) => id)).not.toContain(CREATIVE_FUNNEL_RESULTS_SET_ID);
    expect(library.categories.map(({ name }) => name)).not.toContain('Креативная воронка');
    await as('admin').get(`/api/photo-sets/${CREATIVE_FUNNEL_RESULTS_SET_ID}`).expect(404);

    const plan = await app.get(GenerationScenariosService).prepare('nbp-funnel', {
      prompts: 'Новый кадр',
      firstImage: {
        key: 'generations/creative-funnel/input.png',
        fileName: 'input.png',
        originalName: 'photo.png',
        mimeType: 'image/png',
        size: PNG.length,
      },
      secondImage: null,
    });
    expect(plan.resultsSet.id).toBe(CREATIVE_FUNNEL_RESULTS_SET_ID);

    const runId = randomUUID();
    await app.get(CreateResultRunUseCase).execute({
      runId,
      name: 'Креативная воронка',
      setId: plan.resultsSet.id,
      workflow: 'nbp-funnel',
      ownerId: await userIdOf('maria'),
      ownerLogin: 'maria',
      startedAt: new Date(),
    });
    const resultName = plan.items[0]!.resultName;
    const fileId = await app.get(SaveResultFileUseCase).execute(runId, resultName, PNG);
    const file = await download(
      as('maria').get(`/api/photo-sets/${plan.resultsSet.id}/runs/${runId}/files/${fileId}`),
    );

    expect(file.status).toBe(200);
    expect(file.body).toEqual(PNG);
    await as('admin').delete(`/api/photo-sets/${plan.resultsSet.id}`).expect(404);
  });

  it('Должен принимать фото для апскейла от автора и скрывать их набор из библиотеки', async () => {
    const uploads = '/api/generations/seedvr2-upscale/uploads';
    await createClient(app).post(uploads).expect(401);
    const set = (await as('maria').post(uploads).expect(201)).body as PhotoSetType;
    const ordinarySet = await createSet('Обычный набор для проверки апскейла');
    expect(set).toMatchObject({
      ownerLogin: 'maria',
      photosCount: 0,
    });
    const uploadUrl = `${uploads}/${set.id}/photos`;
    await as('ivan').post(uploadUrl).attach('files', PNG, 'other.png').expect(404);
    await as('admin')
      .post(`${uploads}/${ordinarySet.id}/photos`)
      .attach('files', PNG, 'a.png')
      .expect(404);
    await as('maria').post(uploadUrl).attach('files', PNG, 'a.png').expect(201);
    const {
      set: updated,
      uploaded,
      rejected,
    } = (
      await as('maria')
        .post(uploadUrl)
        .attach('files', JPEG, 'b.jpg')
        .attach('files', Buffer.from('text'), 'fake.png')
        .expect(201)
    ).body as PhotosUploadResultType;
    expect(updated.photosCount).toBe(2);
    expect(uploaded.map(({ name }) => name)).toEqual(['b.jpg']);
    expect(rejected.map(({ name }) => name)).toEqual(['fake.png']);
    expect([...s3.objects.keys()]).toContainEqual(
      expect.stringMatching(/^upscale-uploads\/[^/]+\/b\.jpg$/),
    );
    const library = (await as('maria').get('/api/photo-sets').expect(200))
      .body as PhotoSetsListType;
    expect(library.items.map(({ id }) => id)).not.toContain(set.id);
    expect(library.categories.map(({ name }) => name)).not.toContain('Апскейл');
    await as('maria').get(`/api/photo-sets/${set.id}`).expect(404);

    const plan = await app.get(GenerationScenariosService).prepare('seedvr2-upscale', {
      setId: set.id,
      width: 3000,
    });
    expect(plan.resultsSet.id).toBe(set.id);
    expect(plan.items.map(({ label }) => label)).toEqual(['a.png', 'b.jpg']);

    const saveUpscaleResult = async (setId: string) => {
      const runId = randomUUID();
      await app.get(CreateResultRunUseCase).execute({
        runId,
        name: 'Апскейл',
        setId,
        workflow: 'seedvr2-upscale',
        ownerId: await userIdOf('maria'),
        ownerLogin: 'maria',
        startedAt: new Date(),
      });
      const fileId = await app.get(SaveResultFileUseCase).execute(runId, 'a.png', PNG);
      return { runId, fileId };
    };
    const { runId, fileId } = await saveUpscaleResult(set.id);
    const file = await download(
      as('maria').get(`/api/photo-sets/${set.id}/runs/${runId}/files/${fileId}`),
    );
    expect(file.status).toBe(200);
    expect(file.body).toEqual(PNG);

    await saveUpscaleResult(ordinarySet.id);
    const { body: ordinary } = await as('maria')
      .get(`/api/photo-sets/${ordinarySet.id}`)
      .expect(200);
    expect(ordinary).toMatchObject({ runsCount: 0, runs: [] });
  });
});

describe('Gallery API без S3 (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  const ip = '10.8.1.1';

  beforeAll(async () => {
    // vitest.config оставляет STORAGE_S3_* пустыми
    app = await createTestApp();
    token = (await createClient(app, ip).post('/api/auth/login').send(ADMIN)).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Должен показывать наборы, но объяснять, что фото не загрузить, пока S3 не настроен', async () => {
    const http = createClient(app, ip);
    const auth = `Bearer ${token}`;

    const list = await http.get('/api/photo-sets').set('Authorization', auth).expect(200);
    expect(list.body.storageConfigured).toBe(false);

    const set = (
      await http
        .post('/api/photo-sets')
        .set('Authorization', auth)
        .send({ ...JEANS, name: 'Осень' })
    ).body as PhotoSetType;
    const upload = await http
      .post(`/api/photo-sets/${set.id}/photos`)
      .set('Authorization', auth)
      .attach('files', JPEG, 'a.jpg');

    expect(upload.status).toBe(503);
    expect(upload.body.message).toBe('Хранилище S3 не настроено');
    // опись не разошлась с хранилищем: фото не числится в наборе
    const details = await http.get(`/api/photo-sets/${set.id}`).set('Authorization', auth);
    expect(details.body.photos).toEqual([]);
  });
});
