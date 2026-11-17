import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PHOTO_UPLOAD_BATCH_MAX_FILES } from 'constants/gallery';
import type {
  PhotoDeletionResultType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotosUploadResultType,
  ResultRunArchiveTicketType,
  ResultRunDetailsType,
  StorageUsageType,
} from 'types/gallery';
import type { CreatedInviteType } from 'types/users';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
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

  const createSet = async (name: string, who: keyof typeof tokens = 'maria') =>
    (await as(who).post('/api/photo-sets').send({ name }).expect(201)).body as PhotoSetType;

  const upload = async (setId: string, files: [Buffer, string][]) => {
    let request = as('maria').post(`/api/photo-sets/${setId}/photos`);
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
      createClient(app).delete(`/api/photo-sets/${id}/photos/${id}`),
      createClient(app)
        .post(`/api/photo-sets/${id}/photos/copy`)
        .send({ sourceSetId: id, photoIds: [id] }),
      createClient(app).post(`/api/photo-sets/${id}/runs/${id}/archive-ticket`),
      createClient(app).delete(`/api/photo-sets/${id}`),
    ];

    for (const response of await Promise.all(requests)) expect(response.status).toBe(401);
  });

  it('Должен создавать набор с уникальным без учёта регистра названием', async () => {
    const set = await createSet('Лето 2026');

    expect(set).toMatchObject({
      name: 'Лето 2026',
      ownerLogin: 'maria',
      canManage: true,
      photosCount: 0,
      totalBytes: 0,
    });

    const duplicate = await as('ivan').post('/api/photo-sets').send({ name: '  лето 2026 ' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.message).toBe('Набор с таким названием уже есть');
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
    await as('maria').delete(`/api/photo-sets/${set.id}`).expect(204);
    expect(await usageNow()).toEqual(before);
  });

  it.each(['../evil', 'a/b', 'CON', 'точка.в.конце', ' ', 'x'.repeat(65)])(
    'Должен отклонять название «%s»: оно станет именем папки',
    async (name) => {
      const response = await as('maria').post('/api/photo-sets').send({ name });

      expect(response.status).toBe(400);
    },
  );

  it('Должен загружать фото с кириллическими именами и перечислять не-фото', async () => {
    const set = await createSet('Осень');

    const response = await as('maria')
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
    expect(s3.objects.get('upload/Осень/Фото 1.jpg')).toEqual({
      body: JPEG,
      contentType: 'image/jpeg',
    });

    // повторная загрузка того же файла не дублирует его
    const again = await as('maria')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', PNG, 'B.PNG');
    expect(again.body.uploaded).toEqual([]);
    expect(again.body.rejected).toEqual([
      { name: 'B.PNG', reason: 'В наборе уже есть файл с таким именем' },
    ]);
  });

  it('Должен показывать наборы и фото всем вошедшим, а менять — только автору', async () => {
    const set = await createSet('Зима');
    await as('maria')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', JPEG, 'z.jpg')
      .attach('files', PNG, 'a.png')
      .expect(201);

    const list = (await as('ivan').get('/api/photo-sets').expect(200)).body as PhotoSetsListType;
    expect(list.items.find(({ id }) => id === set.id)).toMatchObject({
      ownerLogin: 'maria',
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
    expect(file.body).toEqual(PNG);

    const upload = await as('ivan')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', PNG, 'c.png');
    expect(upload.status).toBe(403);
    expect((await as('ivan').delete(`/api/photo-sets/${set.id}`)).status).toBe(403);
  });

  it('Должен отклонять фото больше 30 МБ и больше 20 файлов за раз', async () => {
    const set = await createSet('Большие');

    const huge = await as('maria')
      .post(`/api/photo-sets/${set.id}/photos`)
      .attach('files', Buffer.alloc(31 * 1024 * 1024), 'huge.jpg');
    expect(huge.status).toBe(413);
    expect(huge.body.message).toBe('Фото слишком большое');

    let many = as('maria').post(`/api/photo-sets/${set.id}/photos`);
    for (let index = 0; index <= PHOTO_UPLOAD_BATCH_MAX_FILES; index++)
      many = many.attach('files', JPEG, `${index}.jpg`);
    const tooMany = await many;
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toBe('Не удалось принять файлы');

    const empty = await as('maria')
      .post(`/api/photo-sets/${set.id}/photos`)
      .set('Content-Type', 'multipart/form-data; boundary=x')
      .send('--x--\r\n');
    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe('Не выбрано ни одного файла');
  });

  it('Должен давать администратору удалить чужой набор вместе с папкой', async () => {
    const set = await createSet('Удаляемый');
    const { uploaded } = (
      await as('maria')
        .post(`/api/photo-sets/${set.id}/photos`)
        .attach('files', JPEG, 'a.jpg')
        .expect(201)
    ).body as PhotosUploadResultType;

    await as('admin').delete(`/api/photo-sets/${set.id}`).expect(204);

    expect([...s3.objects.keys()].some((key) => key.startsWith('upload/Удаляемый/'))).toBe(false);
    expect((await as('maria').get(`/api/photo-sets/${set.id}`)).status).toBe(404);
    expect(
      (await as('maria').get(`/api/photo-sets/${set.id}/photos/${uploaded[0]!.id}`)).status,
    ).toBe(404);
    // название снова свободно
    await createSet('Удаляемый');
  });

  describe('Переименование набора', () => {
    it('Должен переименовывать набор автору и администратору, не перенося файлы', async () => {
      const set = await createSet('Черновик');
      const [photo] = await upload(set.id, [[JPEG, 'a.jpg']]);

      const forbidden = await as('ivan').patch(`/api/photo-sets/${set.id}`).send({ name: 'Чужой' });
      expect(forbidden.status).toBe(403);

      const renamed = (
        await as('maria')
          .patch(`/api/photo-sets/${set.id}`)
          .send({ name: ' Чистовик ' })
          .expect(200)
      ).body as PhotoSetType;
      expect(renamed).toMatchObject({ id: set.id, name: 'Чистовик', photosCount: 1 });
      await as('admin').patch(`/api/photo-sets/${set.id}`).send({ name: 'Чистовик 2' }).expect(200);

      // файл на месте и открывается по-прежнему
      expect(s3.objects.has('upload/Черновик/a.jpg')).toBe(true);
      await as('maria').get(`/api/photo-sets/${set.id}/photos/${photo!.id}`).expect(200);
      expect(((await as('ivan').get('/api/photo-sets')).body as PhotoSetsListType).items).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: set.id, name: 'Чистовик 2' })]),
      );
    });

    it('Должен не отдавать занятое название и проверять его, как при создании', async () => {
      const first = await createSet('Первый');
      await createSet('Второй');

      const taken = await as('maria').patch(`/api/photo-sets/${first.id}`).send({ name: 'второй' });
      expect(taken.status).toBe(409);
      expect(taken.body.message).toBe('Набор с таким названием уже есть');
      expect(
        (await as('maria').patch(`/api/photo-sets/${first.id}`).send({ name: 'a/b' })).status,
      ).toBe(400);
      // своё же название в другом регистре — можно
      await as('maria').patch(`/api/photo-sets/${first.id}`).send({ name: 'ПЕРВЫЙ' }).expect(200);
    });

    it('Должен класть новый набор со старым названием в свою папку, а не в папку переименованного', async () => {
      const old = await createSet('Папка');
      await upload(old.id, [[JPEG, 'a.jpg']]);
      await as('maria')
        .patch(`/api/photo-sets/${old.id}`)
        .send({ name: 'Папка старая' })
        .expect(200);

      const fresh = await createSet('Папка');
      await upload(fresh.id, [[PNG, 'a.jpg']]);
      await as('maria').delete(`/api/photo-sets/${fresh.id}`).expect(204);

      // новый набор писал в upload/Папка_2 и удалился вместе с ней — файл старого цел
      expect(s3.objects.get('upload/Папка/a.jpg')?.body).toEqual(JPEG);
      expect([...s3.objects.keys()].some((key) => key.startsWith('upload/Папка_2/'))).toBe(false);
      expect(
        ((await as('maria').get(`/api/photo-sets/${old.id}`)).body as PhotoSetDetailsType)
          .photosCount,
      ).toBe(1);
    });
  });

  describe('Удаление фото', () => {
    it('Должен удалять фото вместе с файлом — только автору набора и администратору', async () => {
      const set = await createSet('Удаление фото');
      const [first, second] = await upload(set.id, [
        [JPEG, 'Кадр 1.jpg'],
        [PNG, 'b.png'],
      ]);

      const foreign = await as('ivan').delete(`/api/photo-sets/${set.id}/photos/${first!.id}`);
      expect(foreign.status).toBe(403);

      const response = await as('maria')
        .delete(`/api/photo-sets/${set.id}/photos/${first!.id}`)
        .expect(200);
      const result = response.body as PhotoDeletionResultType;
      expect(result.set).toMatchObject({ id: set.id, photosCount: 1, totalBytes: PNG.length });
      expect(result.usage.usedBytes).toBeGreaterThan(0);
      expect(s3.objects.has('upload/Удаление фото/Кадр 1.jpg')).toBe(false);
      expect(s3.objects.has('upload/Удаление фото/b.png')).toBe(true);

      const details = (await as('ivan').get(`/api/photo-sets/${set.id}`))
        .body as PhotoSetDetailsType;
      expect(details.photos.map(({ id }) => id)).toEqual([second!.id]);
      expect((await as('maria').get(`/api/photo-sets/${set.id}/photos/${first!.id}`)).status).toBe(
        404,
      );
      expect(
        (await as('admin').delete(`/api/photo-sets/${set.id}/photos/${first!.id}`)).status,
      ).toBe(404);
      await as('admin').delete(`/api/photo-sets/${set.id}/photos/${second!.id}`).expect(200);
    });
  });

  describe('Новый набор из отобранных фото', () => {
    it('Должен копировать отобранные фото чужого набора в папку своего с теми же именами', async () => {
      const source = await createSet('Большой набор');
      const [first, , third] = await upload(source.id, [
        [JPEG, 'Кадр 1.jpg'],
        [PNG, 'b.png'],
        [JPEG, 'c.jpg'],
      ]);
      // набор Марии, а компактный собирает Иван — смотреть и брать фото может любой вошедший
      const target = await createSet('Компактный', 'ivan');

      const response = await as('ivan')
        .post(`/api/photo-sets/${target.id}/photos/copy`)
        .send({ sourceSetId: source.id, photoIds: [first!.id, third!.id] })
        .expect(201);

      const result = response.body as PhotosUploadResultType;
      expect(result.uploaded.map(({ name }) => name)).toEqual(['Кадр 1.jpg', 'c.jpg']);
      expect(result.rejected).toEqual([]);
      expect(result.set).toMatchObject({ photosCount: 2, totalBytes: JPEG.length * 2 });
      expect(s3.objects.get('upload/Компактный/Кадр 1.jpg')).toEqual(
        s3.objects.get('upload/Большой набор/Кадр 1.jpg'),
      );
      expect(s3.objects.has('upload/Компактный/b.png')).toBe(false);
      // исходный набор не тронут
      expect(
        ((await as('maria').get(`/api/photo-sets/${source.id}`)).body as PhotoSetDetailsType)
          .photos,
      ).toHaveLength(3);
      // копия — самостоятельный файл: удаление в исходном наборе её не задевает
      await as('maria').delete(`/api/photo-sets/${source.id}/photos/${first!.id}`).expect(200);
      const copied = (await as('ivan').get(`/api/photo-sets/${target.id}`))
        .body as PhotoSetDetailsType;
      const file = await download(
        createClient(app, ips.ivan)
          .get(`/api/photo-sets/${target.id}/photos/${copied.photos[0]!.id}`)
          .set('Authorization', `Bearer ${tokens.ivan}`),
      );
      expect(file.body).toEqual(JPEG);

      // повтор — имена заняты; удалённое из исходного набора — не найдено
      const again = (
        await as('ivan')
          .post(`/api/photo-sets/${target.id}/photos/copy`)
          .send({ sourceSetId: source.id, photoIds: [first!.id, third!.id] })
          .expect(201)
      ).body as PhotosUploadResultType;
      expect(again.uploaded).toEqual([]);
      expect(again.rejected).toEqual([
        { name: first!.id, reason: 'Фото больше нет в исходном наборе' },
        { name: 'c.jpg', reason: 'В наборе уже есть файл с таким именем' },
      ]);
    });

    it('Должен копировать только в свой набор, не в тот же и не больше 50 фото за раз', async () => {
      const source = await createSet('Источник');
      const [photo] = await upload(source.id, [[JPEG, 'a.jpg']]);
      const target = await createSet('Цель', 'ivan');
      const copyTo = (setId: string, who: keyof typeof tokens, photoIds = [photo!.id]) =>
        as(who)
          .post(`/api/photo-sets/${setId}/photos/copy`)
          .send({ sourceSetId: source.id, photoIds });

      expect((await copyTo(target.id, 'maria')).status).toBe(403);

      const same = await copyTo(source.id, 'maria');
      expect(same.status).toBe(400);
      expect(same.body.message).toBe('Копировать фото можно только в другой набор');

      expect((await copyTo(target.id, 'ivan', [])).status).toBe(400);
      expect(
        (
          await copyTo(
            target.id,
            'ivan',
            Array.from({ length: 51 }, () => randomUUID()),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await as('ivan')
            .post(`/api/photo-sets/${target.id}/photos/copy`)
            .send({ sourceSetId: randomUUID(), photoIds: [photo!.id] })
        ).body.message,
      ).toBe('Набор, из которого копируются фото, не найден');
    });
  });

  describe('Архив результатов генерации', () => {
    const RESULT_PNG = Buffer.concat([PNG, Buffer.from('-результат')]);

    /** Генерация Марии с результатами — так их сохраняет modules/generations. */
    const createRun = async (setId: string) => {
      const runId = randomUUID();
      const folder = await app.get(CreateResultRunUseCase).execute({
        runId,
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

    const requestTicket = async (setId: string, runId: string) =>
      (await as('ivan').post(`/api/photo-sets/${setId}/runs/${runId}/archive-ticket`).expect(201))
        .body as ResultRunArchiveTicketType;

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
      expect(response.headers['content-disposition']).toBe(
        `attachment; filename*=UTF-8''${encodeURIComponent(`Архивный_${folder}.zip`)}`,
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

    it('Должен разрешать удалить генерацию её автору и администратору, но не автору набора', async () => {
      const set = await createSet('Чужая генерация', 'ivan');
      const { runId } = await createRun(set.id);

      const canDeleteAs = async (who: keyof typeof tokens) =>
        ((await as(who).get(`/api/photo-sets/${set.id}`)).body as PhotoSetDetailsType).runs[0]
          ?.canDelete;

      expect(await canDeleteAs('maria')).toBe(true);
      expect(await canDeleteAs('admin')).toBe(true);
      // набор Ивана, но генерацию запускала Мария — удаляется она вместе с историей
      expect(await canDeleteAs('ivan')).toBe(false);
      expect((await as('ivan').get(`/api/photo-sets/${set.id}/runs/${runId}`)).body.canDelete).toBe(
        false,
      );
    });

    it('Должен удалять результаты по одному — архив и набор уже без них', async () => {
      const set = await createSet('Отбор результатов', 'ivan');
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
      expect(s3.objects.has(`upload/Отбор результатов/results/${folder}/a.png`)).toBe(false);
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

      const unknown = await as('ivan').post(
        `/api/photo-sets/${set.id}/runs/${randomUUID()}/archive-ticket`,
      );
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
      s3.objects.delete(`upload/Битый/results/${folder}/Кадр 1/Кадр 1_00001_.jpg`);

      const error = await download(createClient(app).get(archiveUrl(set.id, runId, ticket))).then(
        () => null,
        (caught: unknown) => caught as Error,
      );

      expect(error?.message).toMatch(/aborted|socket hang up|ECONNRESET/);
      // оборванное скачивание не записывается как состоявшееся
      expect(await downloadLogComments('Битый')).toEqual([]);
    });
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
      await http.post('/api/photo-sets').set('Authorization', auth).send({ name: 'Осень' })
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
