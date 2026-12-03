import type { NestExpressApplication } from '@nestjs/platform-express';
import { LOGO_PHOTO_MAX_SIZE_BYTES } from 'constants/logo-overlay';
import sharp from 'sharp';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import type {
  LogoPhotosResultType,
  LogoRunDetailsType,
  LogoRunsListType,
  LogoRunType,
  LogoStorageResultType,
} from 'types/logo-overlay';
import type { CreatedInviteType } from 'types/users';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { createClient, createTestAppWithEnv } from '~/shared/test-utils/create-test-app';
import { readZip } from '~/shared/test-utils/read-zip';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';
const MISSING_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';

type UserType = 'admin' | 'maria' | 'ivan';

/** «Добавление логотипа» целиком: запуск, части фото, видимость, архив и удаление. */
describe('Logo overlay (e2e)', () => {
  let app: NestExpressApplication;
  let s3: FakeS3Type;
  let png: Buffer;
  let jpeg: Buffer;
  let small: Buffer;
  const tokens: Record<UserType, string> = { admin: '', maria: '', ivan: '' };
  const ips: Record<UserType, string> = {
    admin: '10.15.0.1',
    maria: '10.15.0.2',
    ivan: '10.15.0.3',
  };

  const as = (user: UserType) => {
    const http = createClient(app, ips[user]);
    const auth = `Bearer ${tokens[user]}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
      delete: (url: string) => http.delete(url).set('Authorization', auth),
    };
  };

  /** Файл ответом — как буфер. */
  const download = (request: ReturnType<ReturnType<typeof createClient>['get']>) =>
    request.buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });

  const register = async (login: string) => {
    const { token } = (
      await as('admin').post('/api/invites').send({ login, description: login }).expect(201)
    ).body as CreatedInviteType;
    await createClient(app)
      .post('/api/registration')
      .send({ token, password: PASSWORD, passwordConfirm: PASSWORD })
      .expect(201);

    return (
      await createClient(app, ips[login as UserType])
        .post('/api/auth/login')
        .send({ login, password: PASSWORD })
    ).body.accessToken as string;
  };

  /** Запуски теста: после него они заканчиваются — у пользователя один идущий запуск за раз. */
  const created: [UserType, string][] = [];

  const createRun = async (user: UserType) => {
    const run = (await as(user).post('/api/logo-runs').expect(201)).body as LogoRunType;
    created.push([user, run.id]);

    return run;
  };

  const finish = (user: UserType, runId: string) => as(user).post(`/api/logo-runs/${runId}/finish`);

  const upload = (user: UserType, runId: string, files: [Buffer, string][]) => {
    let request = as(user).post(`/api/logo-runs/${runId}/photos`);
    for (const [data, name] of files) request = request.attach('files', data, name);

    return request;
  };

  beforeAll(async () => {
    s3 = await startFakeS3();
    app = await createTestAppWithEnv(s3.env);
    tokens.admin = (
      await createClient(app, ips.admin).post('/api/auth/login').send(ADMIN)
    ).body.accessToken;
    tokens.maria = await register('maria');
    tokens.ivan = await register('ivan');

    const white = { width: 1800, height: 2400, channels: 3, background: '#ffffff' } as const;
    png = await sharp({ create: white }).png().toBuffer();
    jpeg = await sharp({ create: white }).jpeg().toBuffer();
    small = await sharp({ create: { ...white, width: 1799 } })
      .png()
      .toBuffer();
  });

  afterEach(async () => {
    // удалённый запуск — 404, он и так освобождён
    for (const [user, runId] of created.splice(0)) await finish(user, runId);
  });

  afterAll(async () => {
    await app.close();
    await s3.close();
  });

  it('Должен давать пользователю один запуск за раз — следующий после «готово»', async () => {
    const first = await createRun('maria');

    const second = await as('maria').post('/api/logo-runs');
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({
      message: 'У вас уже идёт добавление логотипа',
      details: expect.stringContaining('освободится сам через 2 минуты'),
    });
    // у других пользователей — свои запуски
    await createRun('ivan');

    await finish('maria', first.id).expect(204);
    const next = await createRun('maria');
    // в законченный запуск фото не примутся, пока идёт другой
    await upload('maria', first.id, [[png, 'late.png']]).expect(409);
    await upload('maria', next.id, [[png, 'a.png']]).expect(201);
    // чужой запуск не закончить
    await finish('ivan', next.id).expect(404);
  });

  it('Должен применять одно положение SVG на фото разных размеров и блокировать оба вида запуска', async () => {
    const raster = await sharp({
      create: { width: 20, height: 10, channels: 4, background: '#ff0000' },
    })
      .png()
      .toBuffer();
    const svgUrl = '/api/logo-runs/svg?height=0.25&x=1&y=1';
    const startSvg = () => as('maria').post(svgUrl).attach('overlay', raster, 'overlay.png');
    const standard = await createRun('maria');
    await startSvg().expect(409);
    await finish('maria', standard.id).expect(204);

    await as('maria')
      .post(svgUrl)
      .attach('overlay', Buffer.from('<svg/>'), 'overlay.png')
      .expect(400);
    const run = (await startSvg().expect(201)).body as LogoRunType;
    expect(run.kind).toBe('svg');
    created.push(['maria', run.id]);
    await as('maria').post('/api/logo-runs').expect(409);

    const tooSmall = (await upload('maria', run.id, [[small, 'small.png']]).expect(201))
      .body as LogoPhotosResultType;
    expect(tooSmall.processed).toEqual([]);
    expect(tooSmall.rejected).toEqual([
      { name: 'small.png', reason: expect.stringContaining('1800×2400 px') },
    ]);

    for (const height of [2400, 2800]) {
      const width = (height * 3) / 4;
      const input = await sharp({
        create: { width, height, channels: 3, background: '#ffffff' },
      })
        .png()
        .toBuffer();
      const result = (await upload('maria', run.id, [[input, `${height}.png`]]).expect(201))
        .body as LogoPhotosResultType;
      const output = await download(
        as('maria').get(`/api/logo-runs/${run.id}/files/${result.processed[0]!.id}`),
      ).expect(200);
      const image = sharp(output.body as Buffer).removeAlpha();
      const pixel = (left: number, top: number) =>
        image.clone().extract({ left, top, width: 1, height: 1 }).raw().toBuffer();

      expect(await pixel(width - height / 2, (height * 3) / 4)).toEqual(Buffer.from([255, 0, 0]));
      expect(await pixel(width - height / 2 - 1, (height * 3) / 4)).toEqual(
        Buffer.from([255, 255, 255]),
      );
    }

    await finish('maria', run.id).expect(204);
    await upload('maria', run.id, [[png, 'after.png']]).expect(409);
    await createRun('maria');
  });

  it('Должен накладывать логотип на часть фото и хранить в бакете только результаты', async () => {
    const run = await createRun('maria');
    expect(run).toMatchObject({ ownerLogin: 'maria', filesCount: 0, totalBytes: 0 });
    expect(run.name).toMatch(/^maria_\d{2}\.\d{2}\.\d{4}_\d+$/);

    const result = (
      await upload('maria', run.id, [
        [png, 'a.png'],
        [jpeg, 'Фото 1.jpg'],
        [small, 'small.png'],
        [Buffer.from('текст'), 'notes.txt'],
      ]).expect(201)
    ).body as LogoPhotosResultType;

    expect(result.processed.map(({ name }) => name)).toEqual(['a.png', 'Фото 1.jpg']);
    expect(result.rejected).toEqual([
      { name: 'small.png', reason: expect.stringContaining('1800×2400 px') },
      { name: 'notes.txt', reason: 'Расширение не .png, .jpg, .jpeg или .webp' },
    ]);
    expect(result.run.filesCount).toBe(2);
    expect(result.usage.usedBytes).toBeGreaterThanOrEqual(result.run.totalBytes);

    const keys = [...s3.objects.keys()].filter((key) => key.startsWith(`logo-overlays/${run.id}/`));
    expect(keys.sort()).toEqual([
      `logo-overlays/${run.id}/a.png`,
      `logo-overlays/${run.id}/Фото 1.jpg`,
    ]);
    // в бакете — уже с логотипом: не тот файл, что пришёл
    expect(s3.objects.get(`logo-overlays/${run.id}/a.png`)?.body.equals(png)).toBe(false);

    // повтор имени в той же папке — с номером
    const again = (await upload('maria', run.id, [[png, 'A.png']]).expect(201))
      .body as LogoPhotosResultType;
    expect(again.processed.map(({ name }) => name)).toEqual(['A_2.png']);
  });

  it('Должен показывать запуски автору и администратору, а чужим — нет', async () => {
    const mine = await createRun('maria');
    await upload('maria', mine.id, [[png, 'x.png']]).expect(201);
    const adminRun = await createRun('admin');

    const forMaria = (await as('maria').get('/api/logo-runs').expect(200)).body as LogoRunsListType;
    expect(forMaria.items.map(({ id }) => id)).toContain(mine.id);
    expect(forMaria.items.every(({ ownerLogin }) => ownerLogin === 'maria')).toBe(true);
    // новые — первыми
    expect(forMaria.items[0]).toMatchObject({ id: mine.id, filesCount: 1 });

    const forAdmin = (await as('admin').get('/api/logo-runs').expect(200)).body as LogoRunsListType;
    expect(forAdmin.items.map(({ id }) => id)).toEqual(
      expect.arrayContaining([mine.id, adminRun.id]),
    );

    const forIvan = (await as('ivan').get('/api/logo-runs').expect(200)).body as LogoRunsListType;
    expect(forIvan.items.every(({ ownerLogin }) => ownerLogin === 'ivan')).toBe(true);
    await as('ivan').get(`/api/logo-runs/${mine.id}`).expect(404);
    await upload('ivan', mine.id, [[png, 'y.png']]).expect(404);
    await as('ivan').delete(`/api/logo-runs/${mine.id}`).expect(404);
    await as('maria').get(`/api/logo-runs/${adminRun.id}`).expect(404);

    const details = (await as('admin').get(`/api/logo-runs/${mine.id}`).expect(200))
      .body as LogoRunDetailsType;
    expect(details.files.map(({ name }) => name)).toEqual(['x.png']);
  });

  it('Должен отдавать фото с логотипом и собирать архив запуска — весь или выбранное', async () => {
    const run = await createRun('maria');
    const { processed } = (
      await upload('maria', run.id, [
        [png, 'a.png'],
        [jpeg, 'b.jpg'],
      ]).expect(201)
    ).body as LogoPhotosResultType;

    const photo = await download(
      as('maria').get(`/api/logo-runs/${run.id}/files/${processed[0]!.id}`),
    );
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toBe('image/png');
    expect(await sharp(photo.body as Buffer).metadata()).toMatchObject({
      width: 1800,
      height: 2400,
    });
    await as('ivan').get(`/api/logo-runs/${run.id}/files/${processed[0]!.id}`).expect(404);

    const ticketFor = async (body: object) =>
      (
        (await as('maria').post(`/api/logo-runs/${run.id}/archive-ticket`).send(body).expect(201))
          .body as ResultRunArchiveTicketType
      ).ticket;
    const archiveUrl = (ticket: string) =>
      `/api/logo-runs/${run.id}/archive?ticket=${encodeURIComponent(ticket)}`;

    const all = await download(createClient(app).get(archiveUrl(await ticketFor({}))));
    expect(all.status).toBe(200);
    expect(all.headers['content-disposition']).toContain(`${run.name}.zip`);
    expect((await readZip(all.body as Buffer)).map(({ name }) => name).sort()).toEqual([
      'a.png',
      'b.jpg',
    ]);

    const ticket = await ticketFor({ fileIds: [processed[1]!.id] });
    const picked = await download(createClient(app).get(archiveUrl(ticket)));
    const files = await readZip(picked.body as Buffer);
    expect(files.map(({ name }) => name)).toEqual(['b.jpg']);
    expect(files[0]!.data).toEqual(s3.objects.get(`logo-overlays/${run.id}/b.jpg`)?.body);

    // пропуск одноразовый и только к своему запуску
    expect((await download(createClient(app).get(archiveUrl(ticket)))).status).toBe(404);
    await as('ivan').post(`/api/logo-runs/${run.id}/archive-ticket`).send({}).expect(404);
  });

  it('Должен удалять выбранные фото и архив целиком — по кнопке, вместе с файлами в бакете', async () => {
    const run = await createRun('maria');
    const { processed } = (
      await upload('maria', run.id, [
        [png, 'a.png'],
        [png, 'b.png'],
      ]).expect(201)
    ).body as LogoPhotosResultType;

    const afterFiles = (
      await as('maria')
        .post(`/api/logo-runs/${run.id}/files/delete`)
        .send({ fileIds: [processed[0]!.id] })
        .expect(200)
    ).body as LogoStorageResultType;
    expect(afterFiles.usage).toBeDefined();
    expect(s3.objects.has(`logo-overlays/${run.id}/a.png`)).toBe(false);
    expect(
      (
        (await as('maria').get(`/api/logo-runs/${run.id}`).expect(200)).body as LogoRunDetailsType
      ).files.map(({ name }) => name),
    ).toEqual(['b.png']);

    await as('maria').delete(`/api/logo-runs/${run.id}`).expect(200);
    await as('maria').get(`/api/logo-runs/${run.id}`).expect(404);
    expect([...s3.objects.keys()].some((key) => key.startsWith(`logo-overlays/${run.id}/`))).toBe(
      false,
    );
  });

  it('Должен отклонять фото больше 10 МБ, пустую часть и запросы без входа', async () => {
    const run = await createRun('maria');

    await upload('maria', run.id, [
      [Buffer.alloc(LOGO_PHOTO_MAX_SIZE_BYTES + 1), 'big.png'],
    ]).expect(413);
    await as('maria').post(`/api/logo-runs/${run.id}/photos`).field('x', '1').expect(400);
    await as('maria').get(`/api/logo-runs/${MISSING_ID}`).expect(404);
    await as('maria').get('/api/logo-runs/не-uuid').expect(400);
    await createClient(app).get('/api/logo-runs').expect(401);
    await createClient(app).post('/api/logo-runs').expect(401);
  });
});
