import type { NestExpressApplication } from '@nestjs/platform-express';
import type {
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  ResultFileDeletionResultType,
  ResultRunDetailsType,
} from 'types/gallery';
import type {
  GenerationJobEventType,
  GenerationJobsPageType,
  GenerationJobType,
} from 'types/generations';
import type { CreatedInviteType, UsersListType } from 'types/users';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { RESULT_BYTES, startFakeComfy } from '~/modules/generations/specs/fake-comfy-server';
import { PNG_BYTES } from '~/modules/generations/specs/generations-test-kit';
import { createClient, createTestAppWithEnv } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';
const MISSING_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
/** Подкатегория «Джинсы» — её заводит миграция; набор исходников лежит в ней. */
const JEANS_ID = '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6';
const SET_FOLDER = 'Исходные фото товара/Джинсы/Осень';

type FakeComfyType = Awaited<ReturnType<typeof startFakeComfy>>;

const comfyEnv = (fake: FakeComfyType, apiKey = 'e2e-key') => ({
  COMFYUI_API_KEY: apiKey,
  COMFYUI_CLOUD_BASE_URL: fake.url,
  COMFYUI_POLL_INTERVAL: '10ms',
});

/** SSE-поток: data каждого события. */
const parseEvents = (text: string): GenerationJobEventType[] =>
  text
    .split('\n\n')
    .map((block) =>
      block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice('data:'.length).trim())
        .join('\n'),
    )
    .filter(Boolean)
    .map((data) => JSON.parse(data) as GenerationJobEventType);

describe('Generations API (e2e)', () => {
  let app: NestExpressApplication;
  let fake: FakeComfyType;
  let s3: FakeS3Type;
  let adminToken: string;
  let maria: { accessToken: string; id: string };
  let photos: PhotoSetType;
  const adminIp = '10.7.0.1';
  const mariaIp = '10.7.0.2';

  const as = (token: string, ip: string) => {
    const http = createClient(app, ip);
    const auth = `Bearer ${token}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
      delete: (url: string) => http.delete(url).set('Authorization', auth),
    };
  };
  const asAdmin = () => as(adminToken, adminIp);
  const asMaria = () => as(maria.accessToken, mariaIp);

  /** Ход генерации до конца потока: сервер закрывает его, когда генерация закончилась. */
  const watch = async (token: string, ip: string, jobId: string) => {
    const response = await as(token, ip)
      .get(`/api/generations/jobs/${jobId}/events`)
      .buffer(true)
      .parse((res, callback) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          text += chunk;
        });
        res.on('end', () => callback(null, text));
      });

    return {
      response,
      events: response.status === 200 ? parseEvents(response.body as string) : [],
    };
  };

  const startGptCovers = (client: ReturnType<typeof as>, fields: Record<string, string> = {}) =>
    client
      .post('/api/generations/gpt-covers')
      .field('setId', fields.setId ?? photos.id)
      .field('prompt', fields.prompt ?? 'Перекрась водолазку')
      .attach('baseImage', PNG_BYTES, 'водолазка.png');

  const jobOf = async (id: string) =>
    (await asAdmin().get(`/api/generations/jobs/${id}`)).body as GenerationJobType;

  /** Файл ответом — как буфер. */
  const download = (request: ReturnType<ReturnType<typeof as>['get']>) =>
    request.buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });

  /** ID генерации обложек администратора — её смотрят и удаляют тесты истории. */
  let coversJobId: string;
  /** ID воронки Марии — из неё удаляют результат по одному. */
  let funnelJobId: string;

  beforeAll(async () => {
    fake = await startFakeComfy();
    s3 = await startFakeS3();
    app = await createTestAppWithEnv({ ...comfyEnv(fake), ...s3.env });
    adminToken = (await createClient(app, adminIp).post('/api/auth/login').send(ADMIN)).body
      .accessToken;

    const { token } = (
      await asAdmin().post('/api/invites').send({ login: 'maria', description: 'Мария' })
    ).body as CreatedInviteType;
    await createClient(app)
      .post('/api/registration')
      .send({ token, password: PASSWORD, passwordConfirm: PASSWORD });
    const accessToken: string = (
      await createClient(app, mariaIp)
        .post('/api/auth/login')
        .send({ login: 'maria', password: PASSWORD })
    ).body.accessToken;
    const users = (await asAdmin().get('/api/users')).body as UsersListType;
    maria = { accessToken, id: users.items.find(({ login }) => login === 'maria')!.id };

    // набор галереи — исходники генераций
    photos = (
      await asAdmin()
        .post('/api/photo-sets')
        .send({ section: 'product', categoryId: JEANS_ID, wbFolder: null, name: 'Осень' })
    ).body as PhotoSetType;
    await asAdmin()
      .post(`/api/photo-sets/${photos.id}/photos`)
      .attach('files', PNG_BYTES, 'a.png')
      .attach('files', PNG_BYTES, 'b.jpg')
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
    await fake.close();
    await s3.close();
  });

  it('Должен пускать к генерациям только вошедших', async () => {
    const requests = [
      createClient(app).get('/api/generations/status'),
      createClient(app).get('/api/generations/jobs'),
      createClient(app).get(`/api/generations/jobs/${MISSING_ID}/events`),
      createClient(app).delete(`/api/generations/jobs/${MISSING_ID}/results/${MISSING_ID}`),
      createClient(app)
        .post('/api/generations/gpt-covers')
        .attach('baseImage', PNG_BYTES, 'base.png'),
    ];

    for (const response of await Promise.all(requests)) expect(response.status).toBe(401);
  });

  it('Должен показывать готовность Comfy Cloud и очереди', async () => {
    const response = await asMaria().get('/api/generations/status');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      apiKeyConfigured: true,
      cloud: { ok: true, message: 'Comfy Cloud доступен, ключ принят' },
      queueAvailable: true,
    });
  });

  it('Должен генерировать обложки из набора и класть результаты в его results/', async () => {
    const started = await startGptCovers(asAdmin()).field('model', 'gpt-image-2.6-sunburst');

    expect(started.status).toBe(201);
    const job = started.body as GenerationJobType;
    expect(job).toMatchObject({
      // название присваивается само: ник, дата и время в секундах
      name: expect.stringMatching(/^admin_\d{2}\.\d{2}\.\d{4}_\d+$/),
      workflow: 'gpt-covers',
      model: 'gpt-image-2.6-sunburst',
      ownerLogin: 'admin',
      results: { setId: photos.id, setName: 'Джинсы / Осень' },
      counts: { total: 2 },
      items: [{ label: 'a.png' }, { label: 'b.jpg' }],
    });

    const { response, events } = await watch(adminToken, adminIp, job.id);
    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(events[0]).toMatchObject({ type: 'snapshot', job: { id: job.id } });
    const finished = events.at(-1)!;
    expect(finished).toMatchObject({
      type: 'update',
      job: { status: 'completed', counts: { done: 2, failed: 0 } },
    });
    const folder = finished.job.results.folder!;
    expect(folder).toMatch(/^gpt-covers_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/);

    // результаты — рядом с исходниками, в папке генерации
    expect(s3.objects.get(`${SET_FOLDER}/results/${folder}/a.png`)?.body).toEqual(RESULT_BYTES);
    expect(s3.objects.get(`${SET_FOLDER}/results/${folder}/b.jpg`)?.body).toEqual(RESULT_BYTES);
    // базовое изображение осталось с генерацией — для истории
    expect(
      [...s3.objects.keys()].filter((key) => key.startsWith(`generations/${job.id}/`)),
    ).toHaveLength(1);

    // и видны в галерее у этого набора
    const set = (await asMaria().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType;
    expect(set.runs[0]).toMatchObject({
      id: job.id,
      folder,
      workflow: 'gpt-covers',
      ownerLogin: 'admin',
      // запустил администратор: удалить генерацию из галереи Мария не может
      canDelete: false,
      filesCount: 2,
    });
    expect(
      ((await asAdmin().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType).runs[0]
        ?.canDelete,
    ).toBe(true);
    const run = (await asMaria().get(`/api/photo-sets/${photos.id}/runs/${job.id}`))
      .body as ResultRunDetailsType;
    expect(run.files.map(({ name }) => name)).toEqual(['a.png', 'b.jpg']);
    const file = await download(
      asMaria().get(`/api/photo-sets/${photos.id}/runs/${job.id}/files/${run.files[0]!.id}`),
    );
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.body).toEqual(RESULT_BYTES);
    coversJobId = job.id;

    // ключ уходит в Cloud, но не на хост с подписанной ссылкой
    expect(fake.received('POST', '/api/prompt')[0]!.headers['x-api-key']).toBe('e2e-key');
    expect(fake.received('GET', '/storage/out.png')[0]!.headers['x-api-key']).toBeUndefined();
  });

  it('Должен выполнять воронку NBP и называть результаты как раньше — funnel_00001_.png…', async () => {
    const before = fake.received('POST', '/api/prompt').length;

    const started = await asMaria()
      .post('/api/generations/nbp-funnel')
      .field('prompts', 'один\n\nдва\n\nтри\n\nчетыре\n\nпять')
      .field('setId', photos.id)
      .attach('image1', PNG_BYTES, 'face.png');

    expect(started.status).toBe(201);
    const { events } = await watch(maria.accessToken, mariaIp, started.body.id);
    const finished = events.at(-1)!;
    expect(finished).toMatchObject({ job: { status: 'completed', counts: { done: 5 } } });

    const submitted = fake
      .received('POST', '/api/prompt')
      .slice(before)
      .map(({ body }) => JSON.parse(body.toString()));
    expect(submitted).toHaveLength(5);
    expect(submitted[0].extra_data).toEqual({ api_key_comfy_org: 'e2e-key' });
    expect(submitted.map(({ prompt }) => Object.keys(prompt).length)).toEqual(Array(5).fill(3));

    const prefix = `${SET_FOLDER}/results/${finished.job.results.folder}/`;
    // задачи идут параллельно — файлы появляются в порядке готовности
    expect(
      [...s3.objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length))
        .sort(),
    ).toEqual([1, 2, 3, 4, 5].map((n) => `funnel_0000${n}_.png`));
    funnelJobId = started.body.id;
  });

  describe('Проверка формы до постановки в очередь', () => {
    it('Должен отклонять версию из другого семейства моделей', async () => {
      const response = await startGptCovers(asMaria()).field('model', 'seedream 5.0 pro');

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Эта версия модели недоступна для выбранного сценария');
    });

    it('Должен называть, что набора нет', async () => {
      const response = await startGptCovers(asMaria(), { setId: MISSING_ID });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Набор не найден');
    });

    it('Должен проверять поля схемой, как на фронте', async () => {
      const response = await startGptCovers(asMaria(), { setId: 'не-uuid' });

      expect(response.status).toBe(400);
      expect(response.body.details).toBe('setId: Выберите набор с фотографиями');
    });

    it('Должен требовать изображение и проверять, что это изображение', async () => {
      const withoutImage = await asMaria()
        .post('/api/generations/gpt-covers')
        .field('setId', photos.id)
        .field('prompt', 'Перекрась');
      expect(withoutImage.body).toMatchObject({
        statusCode: 400,
        message: 'Загрузите базовое изображение',
      });

      const notImage = await asMaria()
        .post('/api/generations/gpt-covers')
        .field('setId', photos.id)
        .field('prompt', 'Перекрась')
        .attach('baseImage', Buffer.from('<svg onload="alert(1)"/>'), 'base.png');
      expect(notImage.body).toMatchObject({
        statusCode: 400,
        message: 'Файл не похож на изображение PNG, JPEG или WebP',
      });
    });

    it('Должен не принимать изображение больше 20 МБ', async () => {
      const response = await asMaria()
        .post('/api/generations/nbp-covers')
        .field('setId', photos.id)
        .attach('baseImage', Buffer.alloc(21 * 1024 * 1024), 'huge.png');

      expect(response.status).toBe(413);
      expect(response.body).toMatchObject({
        message: 'Изображение слишком большое',
        details: 'Не больше 20 МБ',
      });
    });
  });

  describe('Перезапуск задач с другим промптом', () => {
    const rerunUrl = () => `/api/generations/jobs/${coversJobId}/rerun`;
    const runFiles = async () =>
      (
        (await asMaria().get(`/api/photo-sets/${photos.id}/runs/${coversJobId}`))
          .body as ResultRunDetailsType
      ).files.map(({ name }) => name);

    it('Должен перезапускать задачу тем же сценарием в папку той же генерации', async () => {
      const covers = await jobOf(coversJobId);
      const resultKey = `${SET_FOLDER}/results/${covers.results.folder}/a_2.png`;
      const before = fake.received('POST', '/api/prompt').length;

      // обложки запускал администратор — Марии их задачи не перезапустить
      expect(
        (
          await asMaria()
            .post(rerunUrl())
            .send({ itemIndexes: [0], prompt: 'новый' })
        ).status,
      ).toBe(403);

      const started = await asAdmin()
        .post(rerunUrl())
        .send({ itemIndexes: [0], prompt: 'Перекрась водолазку в синий' })
        .expect(201);
      const rerun = started.body as GenerationJobType;
      expect(rerun).toMatchObject({
        workflow: 'gpt-covers',
        model: 'gpt-image-2.6-sunburst',
        prompt: 'Перекрась водолазку в синий',
        rerunOf: { jobId: coversJobId, itemIndexes: [0] },
        // у перезапуска — своё название: кто и когда перезапустил
        name: expect.stringMatching(/^admin_\d{2}\.\d{2}\.\d{4}_\d+$/),
        results: { setId: photos.id, setName: 'Джинсы / Осень', runId: coversJobId },
        // тот же вход: базовое изображение генерации и фото набора
        inputs: covers.inputs,
        items: [{ label: 'a.png', sources: covers.items[0]!.sources, result: { name: 'a_2.png' } }],
      });
      const { events } = await watch(adminToken, adminIp, rerun.id);
      expect(events.at(-1)).toMatchObject({
        job: {
          status: 'completed',
          counts: { done: 1 },
          results: { folder: covers.results.folder },
        },
      });

      // в Cloud ушёл новый промпт
      const [prompt] = fake
        .received('POST', '/api/prompt')
        .slice(before)
        .map(({ body }) => JSON.stringify(JSON.parse(body.toString())));
      expect(prompt).toContain('Перекрась водолазку в синий');
      expect(prompt).toContain('gpt-image-2.6-sunburst');
      // результат — рядом с прежним, в той же генерации; своей папки у перезапуска нет
      expect(s3.objects.get(resultKey)?.body).toEqual(RESULT_BYTES);
      expect(await runFiles()).toEqual(['a.png', 'a_2.png', 'b.jpg']);
      const set = (await asMaria().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType;
      expect(set.runs.map(({ id }) => id)).not.toContain(rerun.id);

      // результат удалили из галереи — в истории перезапуска задача помечена удалённой
      const { fileId } = (await jobOf(rerun.id)).items[0]!.result!;
      await asAdmin().delete(`/api/generations/jobs/${coversJobId}/results/${fileId}`).expect(200);
      expect((await jobOf(rerun.id)).items[0]!.result).toMatchObject({
        fileId: null,
        deleted: true,
      });
      await asAdmin().delete(`/api/generations/jobs/${rerun.id}`).expect(204);

      // удалили перезапуск из истории — ушёл только его результат
      const again = (
        await asAdmin()
          .post(rerunUrl())
          .send({ itemIndexes: [1], prompt: 'ещё' })
          .expect(201)
      ).body as GenerationJobType;
      await watch(adminToken, adminIp, again.id);
      expect(await runFiles()).toEqual(['a.png', 'b.jpg', 'b_2.jpg']);
      await asAdmin().delete(`/api/generations/jobs/${again.id}`).expect(204);
      expect(await runFiles()).toEqual(['a.png', 'b.jpg']);
    });

    it('Должен проверять номера задач и промпт', async () => {
      expect(
        (
          await asAdmin()
            .post(rerunUrl())
            .send({ itemIndexes: [-1], prompt: 'x' })
        ).status,
      ).toBe(400);
      expect(
        (
          await asAdmin()
            .post(rerunUrl())
            .send({ itemIndexes: [0], prompt: '   ' })
        ).status,
      ).toBe(400);
      expect(
        (
          await asAdmin()
            .post(rerunUrl())
            .send({ itemIndexes: [99], prompt: 'x' })
        ).status,
      ).toBe(404);
    });
  });

  it('Должен генерировать по отобранным в галерее фото и брать базовое изображение оттуда же', async () => {
    const set = (await asAdmin().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType;
    const [first, second] = set.photos;

    const started = await asAdmin()
      .post('/api/generations/gpt-covers')
      .field('setId', photos.id)
      // multipart: отбор — строкой через запятую
      .field('photoIds', [first!.id].join(','))
      .field('baseImagePhotoId', second!.id)
      .field('prompt', 'Обложка из галереи')
      .expect(201);
    const job = started.body as GenerationJobType;

    expect(job).toMatchObject({
      counts: { total: 1 },
      inputs: [{ field: 'baseImage', name: second!.name }],
      items: [{ label: first!.name }],
    });
    await watch(adminToken, adminIp, job.id);
    // фото галереи скопировано к генерации
    expect(
      [...s3.objects.keys()].filter((key) => key.startsWith(`generations/${job.id}/`)),
    ).toHaveLength(1);

    const wrong = await asAdmin()
      .post('/api/generations/gpt-covers')
      .field('setId', photos.id)
      .field('photoIds', 'not-a-uuid')
      .field('prompt', 'x')
      .attach('baseImage', PNG_BYTES, 'base.png');
    expect(wrong.status).toBe(400);

    // история других тестов считает генерации — эта своё отработала
    await asAdmin().delete(`/api/generations/jobs/${job.id}`).expect(204);
  });

  describe('История', () => {
    it('Должен показывать генерации всех пользователей постранично, mine — только свои', async () => {
      const all = (await asMaria().get('/api/generations/jobs?pageSize=1'))
        .body as GenerationJobsPageType;
      expect(all).toMatchObject({ page: 1, pageSize: 1, total: 2, items: { length: 1 } });

      const mine = (await asMaria().get('/api/generations/jobs?mine=true'))
        .body as GenerationJobsPageType;
      expect(mine.items.map(({ ownerLogin, canManage }) => [ownerLogin, canManage])).toEqual([
        ['maria', true],
      ]);

      const covers = (await asMaria().get('/api/generations/jobs?workflow=gpt-covers'))
        .body as GenerationJobsPageType;
      expect(covers.items).toMatchObject([
        { id: coversJobId, ownerLogin: 'admin', canManage: false, prompt: 'Перекрась водолазку' },
      ]);
      expect((await asMaria().get('/api/generations/jobs?status=nope')).status).toBe(400);
    });

    it('Должен показывать, что было на входе каждой задачи и что получилось', async () => {
      const job = (await asMaria().get(`/api/generations/jobs/${coversJobId}`))
        .body as GenerationJobType;
      const photoIds = (
        (await asMaria().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType
      ).photos.map(({ id }) => id);
      const run = (await asMaria().get(`/api/photo-sets/${photos.id}/runs/${coversJobId}`))
        .body as ResultRunDetailsType;

      expect(job).toMatchObject({
        canManage: false,
        prompt: 'Перекрась водолазку',
        // имя файла у пользователя — с кириллицей, как прислал браузер
        inputs: [{ field: 'baseImage', name: 'водолазка.png', size: PNG_BYTES.length }],
      });
      expect(job.items).toEqual(
        ['a.png', 'b.jpg'].map((name, index) => ({
          label: name,
          status: 'done',
          error: null,
          prompt: null,
          sources: [
            { kind: 'input', field: 'baseImage' },
            {
              kind: 'photo',
              setId: photos.id,
              setName: 'Джинсы / Осень',
              sourceFolder: 'Исходные фото товара/Джинсы/Осень',
              photoId: photoIds[index],
              name,
            },
          ],
          result: {
            name,
            fileId: run.files.find((file) => file.name === name)!.id,
            deleted: false,
          },
        })),
      );

      const input = await download(
        asMaria().get(`/api/generations/jobs/${coversJobId}/inputs/baseImage`),
      );
      expect(input.status).toBe(200);
      expect(input.headers['content-type']).toBe('image/png');
      expect(input.body).toEqual(PNG_BYTES);
      // у обложек нет изображений воронки
      expect(
        (await asMaria().get(`/api/generations/jobs/${coversJobId}/inputs/firstImage`)).status,
      ).toBe(404);
      expect((await asMaria().get(`/api/generations/jobs/${coversJobId}/inputs/nope`)).status).toBe(
        400,
      );
    });

    it('Должен давать останавливать и удалять генерацию только автору и администратору', async () => {
      expect((await asMaria().post(`/api/generations/jobs/${coversJobId}/stop`)).status).toBe(403);
      const forbidden = await asMaria().delete(`/api/generations/jobs/${coversJobId}`);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.message).toBe(
        'Остановить и удалить генерацию может её автор или администратор',
      );
      expect((await asMaria().get(`/api/generations/jobs/${coversJobId}/events`)).status).toBe(200);
    });

    it('Должен удалять один результат — из галереи и с пометкой в истории — только автору и администратору', async () => {
      const usage = async () =>
        ((await asAdmin().get('/api/photo-sets')).body as PhotoSetsListType).usage.usedBytes;
      const resultUrl = (jobId: string, fileId: string) =>
        `/api/generations/jobs/${jobId}/results/${fileId}`;

      // генерацию обложек запускал администратор — Марии её результаты не удалить
      const covers = await jobOf(coversJobId);
      const forbidden = await asMaria().delete(
        resultUrl(coversJobId, covers.items[0]!.result!.fileId!),
      );
      expect(forbidden.status).toBe(403);

      const funnel = await jobOf(funnelJobId);
      const { name, fileId } = funnel.items[0]!.result!;
      const usedBefore = await usage();

      const response = await asMaria().delete(resultUrl(funnelJobId, fileId!)).expect(200);

      const result = response.body as ResultFileDeletionResultType;
      expect(result.run).toMatchObject({ id: funnelJobId, filesCount: 4 });
      expect(result.usage.usedBytes).toBe(usedBefore - RESULT_BYTES.length);
      expect(s3.objects.has(`${SET_FOLDER}/results/${funnel.results.folder}/${name}`)).toBe(false);
      // в галерее его больше нет
      const run = (await asMaria().get(`/api/photo-sets/${photos.id}/runs/${funnelJobId}`))
        .body as ResultRunDetailsType;
      expect(run.files.map((file) => file.name)).not.toContain(name);
      // а в истории задача осталась — без файла и с пометкой; остальные не тронуты
      const after = await jobOf(funnelJobId);
      expect(after.counts.done).toBe(5);
      expect(after.items[0]).toMatchObject({
        status: 'done',
        result: { name, fileId: null, deleted: true },
      });
      expect(after.items[1]!.result).toMatchObject({ deleted: false });
      expect(after.items[1]!.result!.fileId).not.toBeNull();
      // второй раз удалять нечего
      expect((await asMaria().delete(resultUrl(funnelJobId, fileId!))).status).toBe(404);

      const comments = (
        (
          await asAdmin().get(
            `/api/logs?search=${encodeURIComponent(`Удаление результата «${name}»`)}`,
          )
        ).body as { items: { comment?: string }[] }
      ).items.map(({ comment }) => comment);
      expect(comments).toEqual([
        `Удаление результата «${name}» генерации «Креативная воронка (Nano Banana 2)» (maria)`,
      ]);
    });

    it('Должен удалять генерацию вместе с её результатами и изображениями формы', async () => {
      const usage = async () =>
        ((await asAdmin().get('/api/photo-sets')).body as PhotoSetsListType).usage.usedBytes;
      const usedBefore = await usage();
      const run = (await asAdmin().get(`/api/photo-sets/${photos.id}/runs/${coversJobId}`))
        .body as ResultRunDetailsType;

      expect((await asAdmin().delete(`/api/generations/jobs/${coversJobId}`)).status).toBe(204);

      expect((await asAdmin().get(`/api/generations/jobs/${coversJobId}`)).status).toBe(404);
      expect((await asAdmin().get(`/api/photo-sets/${photos.id}/runs/${coversJobId}`)).status).toBe(
        404,
      );
      expect(
        [...s3.objects.keys()].filter(
          (key) =>
            key.startsWith(`generations/${coversJobId}/`) ||
            key.startsWith(`${SET_FOLDER}/results/${run.folder}/`),
        ),
      ).toEqual([]);
      // освободилось место результатов и базового изображения
      expect(await usage()).toBe(usedBefore - 2 * RESULT_BYTES.length - PNG_BYTES.length);
      // фото набора не тронуты
      expect(
        ((await asAdmin().get(`/api/photo-sets/${photos.id}`)).body as PhotoSetDetailsType).photos,
      ).toHaveLength(2);
    });
  });

  it('Должен генерировать обложки и адаптив воронки моделью Seedream 5.5 — меняя промпт и seed', async () => {
    const before = fake.received('POST', '/api/prompt').length;

    const covers = await asAdmin()
      .post('/api/generations/seedream-covers')
      .field('setId', photos.id)
      .field('prompt', 'Обложка Seedream')
      .attach('baseImage', PNG_BYTES, 'base.png');
    expect(covers.status).toBe(201);
    expect(covers.body).toMatchObject({ workflow: 'seedream-covers', counts: { total: 2 } });
    const coversDone = (await watch(adminToken, adminIp, covers.body.id)).events.at(-1)!;
    expect(coversDone).toMatchObject({ job: { status: 'completed', counts: { done: 2 } } });
    expect(coversDone.job.results.folder).toMatch(/^seedream-covers_/);
    expect(
      s3.objects.get(`${SET_FOLDER}/results/${coversDone.job.results.folder}/a.png`)?.body,
    ).toEqual(RESULT_BYTES);

    const wb = (
      await asAdmin()
        .post('/api/photo-sets')
        .send({
          section: 'wb',
          categoryId: JEANS_ID,
          wbFolder: 'funnels',
          name: 'Шаблоны',
        })
        .expect(201)
    ).body as PhotoSetType;
    await asAdmin()
      .post(`/api/photo-sets/${wb.id}/photos`)
      .attach('files', PNG_BYTES, 'a.png')
      .attach('files', PNG_BYTES, 'b.jpg')
      .expect(201);
    const adaptive = await asAdmin()
      .post('/api/generations/seedream-funnel-adaptive')
      .send({ firstSetId: wb.id, secondSetId: photos.id, prompt: 'Адаптив Seedream' });
    expect(adaptive.status).toBe(201);
    const adaptiveDone = (await watch(adminToken, adminIp, adaptive.body.id)).events.at(-1)!;
    expect(adaptiveDone).toMatchObject({ job: { status: 'completed', counts: { done: 4 } } });

    const submitted = fake
      .received('POST', '/api/prompt')
      .slice(before)
      .map(({ body }) => (JSON.parse(body.toString()) as { prompt: ComfyWorkflowType }).prompt);
    expect(submitted).toHaveLength(6);
    for (const prompt of submitted)
      expect(prompt['1']).toMatchObject({
        class_type: 'ByteDanceSeedreamNodeV3',
        inputs: {
          model: 'seedream 5.5',
          'model.size_preset': '(2K) 1776x2368 (3:4)',
          'model.watermark': false,
        },
      });
    const seeds = submitted.map((prompt) => Number(prompt['1']!.inputs['model.seed']));
    for (const seed of seeds) expect(seed >= 1 && seed <= 10_000).toBe(true);
    expect(new Set(seeds).size).toBeGreaterThan(1);
    expect(submitted[0]!['1']!.inputs.prompt).toBe('Обложка Seedream');
    expect(submitted.at(-1)!['1']!.inputs.prompt).toBe('Адаптив Seedream');
  });

  it('Должен ставить генерации в очередь друг за другом, снимать с неё и мягко останавливать идущую', async () => {
    fake.state.hold = true;
    const running = (await startGptCovers(asAdmin()).expect(201)).body as GenerationJobType;
    await expect.poll(async () => (await jobOf(running.id)).status).toBe('running');

    const queued = await startGptCovers(asMaria());
    expect(queued.status).toBe(201);
    expect(queued.body).toMatchObject({ status: 'queued', queuePosition: 1 });

    const busy = await startGptCovers(asAdmin());
    expect(busy.status).toBe(409);
    expect(busy.body.message).toBe('У вас уже есть генерация в очереди или в работе');

    const cancelled = await asMaria().post(`/api/generations/jobs/${queued.body.id}/stop`);
    expect(cancelled.body).toMatchObject({
      status: 'stopped',
      queuePosition: null,
      counts: { skipped: 2 },
    });
    // генерация так и не началась — её базовое изображение больше не нужно
    expect(
      [...s3.objects.keys()].some((key) => key.startsWith(`generations/${queued.body.id}/`)),
    ).toBe(false);
    // удалить идущую нельзя — сначала остановить
    expect((await asAdmin().delete(`/api/generations/jobs/${running.id}`)).status).toBe(409);

    const stopping = await asAdmin().post(`/api/generations/jobs/${running.id}/stop`);
    expect(stopping.status).toBe(200);
    expect(stopping.body.status).toBe('stopping');

    fake.state.hold = false;
    const { events } = await watch(adminToken, adminIp, running.id);
    // запущенные задачи доработали — результат сохранён, но генерация помечена остановленной
    expect(events.at(-1)).toMatchObject({ job: { status: 'stopped', counts: { done: 2 } } });
  });

  it('Должен запускать обложки по фото из разных папок и сохранять их исходные наборы', async () => {
    const addSet = async (name: string): Promise<PhotoSetType> =>
      (
        await asAdmin()
          .post('/api/photo-sets')
          .send({ section: 'product', categoryId: JEANS_ID, wbFolder: null, name })
          .expect(201)
      ).body as PhotoSetType;
    const second = await addSet('Вторая папка');
    const destination = await addSet('Результаты подборки');
    await asAdmin()
      .post(`/api/photo-sets/${second.id}/photos`)
      .attach('files', PNG_BYTES, 'a.png')
      .expect(201);
    const detail = async (id: string) =>
      (await asAdmin().get(`/api/photo-sets/${id}`).expect(200)).body as PhotoSetDetailsType;
    const original = (await detail(photos.id)).photos[0]!;
    const other = (await detail(second.id)).photos[0]!;

    const missing = await startGptCovers(asAdmin(), { setId: destination.id })
      .field('sourcePhotoIds', [other.id, MISSING_ID].join(','))
      .expect(400);
    expect(missing.body.message).toMatch(/фото из подборки больше недоступны/);

    const response = await startGptCovers(asAdmin(), { setId: destination.id })
      .field('sourcePhotoIds', [other.id, original.id, other.id].join(','))
      .expect(201);
    const { id } = response.body as GenerationJobType;
    const { events } = await watch(adminToken, adminIp, id);
    expect(events.at(-1)).toMatchObject({ job: { status: 'completed', counts: { done: 2 } } });
    const job = await jobOf(id);

    expect(job.results.setId).toBe(destination.id);
    expect(job.items).toMatchObject([
      {
        sources: [
          { kind: 'input' },
          { photoId: other.id, setId: second.id, setName: 'Джинсы / Вторая папка' },
        ],
      },
      {
        sources: [
          { kind: 'input' },
          { photoId: original.id, setId: photos.id, setName: 'Джинсы / Осень' },
        ],
      },
    ]);
    expect(new Set(job.items.map(({ result }) => result?.name)).size).toBe(2);
  });

  it('Должен останавливать генерации пользователя, которого заблокировали', async () => {
    fake.state.hold = true;
    const started = await startGptCovers(asMaria());
    expect(started.status).toBe(201);
    await expect.poll(async () => (await jobOf(started.body.id)).status).toBe('running');

    expect((await asAdmin().post(`/api/users/${maria.id}/disable`)).status).toBe(200);
    expect((await jobOf(started.body.id)).status).toBe('stopping');

    fake.state.hold = false;
    const { events } = await watch(adminToken, adminIp, started.body.id);
    expect(events.at(-1)).toMatchObject({ job: { status: 'stopped' } });
  });
});

describe('Generations API без ключа Comfy (e2e)', () => {
  let app: NestExpressApplication;
  let fake: FakeComfyType;
  let token: string;
  const ip = '10.7.1.1';

  beforeAll(async () => {
    fake = await startFakeComfy();
    app = await createTestAppWithEnv(comfyEnv(fake, ''));
    token = (await createClient(app, ip).post('/api/auth/login').send(ADMIN)).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await fake.close();
  });

  it('Должен сразу объяснять, что ключ не задан, и не ходить в Comfy', async () => {
    const status = await createClient(app, ip)
      .get('/api/generations/status')
      .set('Authorization', `Bearer ${token}`);
    expect(status.body).toMatchObject({
      apiKeyConfigured: false,
      cloud: { ok: false, message: 'Не задан ключ ComfyUI' },
    });

    const started = await createClient(app, ip)
      .post('/api/generations/nbp-funnel-adaptive')
      .set('Authorization', `Bearer ${token}`)
      .send({ firstSetId: MISSING_ID, secondSetId: MISSING_ID, prompt: 'Адаптив' });

    expect(started.status).toBe(503);
    expect(started.body).toMatchObject({
      message: 'Не задан ключ ComfyUI',
      details: expect.stringContaining('«Настройках»'),
    });
    expect(fake.received('POST', '/api/prompt')).toHaveLength(0);
  });
});
