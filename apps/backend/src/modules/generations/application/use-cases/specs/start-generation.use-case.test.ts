import { HttpStatus, type HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  createGenerationsKit,
  holdCloud,
  itemStatuses,
  IVAN,
  MARIA,
  PNG_BYTES,
  photoIdOf,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const covers = (overrides = {}) => ({
  setId: SET_IDS.photos,
  prompt: 'Обложка',
  baseImage: uploadedPng(),
  ...overrides,
});

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException & Partial<ErrorWithDetails>,
  );

describe('StartGenerationUseCase', () => {
  it('Должен сразу отвечать 503 с подсказкой, если ключ Comfy не задан', async () => {
    const kit = await createGenerationsKit({ COMFYUI_API_KEY: '' });

    const error = await catchError(kit.startGeneration.execute(MARIA, 'gpt-covers', covers()));

    expect(error.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(error.message).toBe('Не задан ключ ComfyUI');
    expect(error.details).toContain('«Настройках»');
    expect(kit.photoSetSources.execute).not.toHaveBeenCalled();
  });

  it('Должен ставить генерацию в очередь и отвечать сразу, не дожидаясь ComfyUI', async () => {
    const kit = await createGenerationsKit();
    kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png');
    holdCloud(kit);

    const job = await kit.startGeneration.execute(MARIA, 'nbp-covers', covers());

    expect(job).toMatchObject({
      workflow: 'nbp-covers',
      status: 'queued',
      queuePosition: 1,
      ownerLogin: 'maria',
      results: { setId: SET_IDS.photos, setName: 'Осень', folder: null },
      startedAt: null,
      counts: { total: 2, pending: 2, done: 0 },
      items: [
        { label: 'a.png', status: 'pending', error: null },
        { label: 'b.png', status: 'pending', error: null },
      ],
    });
    // базовое изображение ждёт очереди в хранилище
    expect(kit.storage.keys()).toContainEqual(
      expect.stringMatching(`^generations/${job.id}/input_`),
    );
  });

  describe('Проверка входа до постановки в очередь — 400', () => {
    it.each([
      [
        'нет базового изображения',
        covers({ baseImage: undefined }),
        'Загрузите базовое изображение',
      ],
      [
        'файл — не изображение',
        covers({
          baseImage: { originalName: 'x.png', mimeType: 'image/png', data: Buffer.from('<svg/>') },
        }),
        'Файл не похож на изображение PNG, JPEG или WebP',
      ],
      ['набора нет', covers({ setId: SET_IDS.models }), 'Набор не найден'],
      ['набор пустой', covers({ setId: SET_IDS.empty }), 'В наборе нет фото'],
    ])('%s', async (_, input, message) => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      kit.addSet(SET_IDS.empty, 'Пусто');

      const error = await catchError(kit.startGeneration.execute(MARIA, 'nbp-covers', input));

      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.message).toBe(message);
      expect(await kit.store.findPage({ page: 1, pageSize: 20 })).toMatchObject({ total: 0 });
      expect(kit.storage.keys().filter((key) => key.startsWith('generations/'))).toEqual([]);
    });

    it('Должен называть, какой из двух наборов не найден', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.models, 'Модели', 'm.png');
      kit.markAsWbSet(SET_IDS.models);

      const error = await catchError(
        kit.startGeneration.execute(MARIA, 'gpt-funnel-adaptive', {
          firstSetId: SET_IDS.models,
          secondSetId: SET_IDS.refs,
          prompt: 'Адаптив',
        }),
      );

      expect(error.message).toBe('Второй набор не найден');
    });

    it('Должен требовать хотя бы один промпт и набор для результатов в воронке', async () => {
      const kit = await createGenerationsKit();
      const funnel = { firstImage: uploadedPng(), setId: SET_IDS.photos };

      expect(
        (
          await catchError(
            kit.startGeneration.execute(MARIA, 'nbp-funnel', { ...funnel, prompts: '\n\n' }),
          )
        ).message,
      ).toBe('Не найдено ни одного промпта');
      expect(
        (
          await catchError(
            kit.startGeneration.execute(MARIA, 'nbp-funnel', { ...funnel, prompts: 'один' }),
          )
        ).message,
      ).toBe('Набор для результатов не найден');
    });

    it('Должен не пускать генерацию больше 10 000 задач', async () => {
      const kit = await createGenerationsKit();
      const names = Array.from({ length: 101 }, (_, index) => `${index}.png`);
      kit.addSet(SET_IDS.models, 'Модели', ...names);
      kit.markAsWbSet(SET_IDS.models);
      kit.addSet(SET_IDS.refs, 'Референсы', ...names);

      const error = await catchError(
        kit.startGeneration.execute(MARIA, 'gpt-funnel-adaptive', {
          firstSetId: SET_IDS.models,
          secondSetId: SET_IDS.refs,
          prompt: 'Адаптив',
        }),
      );

      expect(error.message).toBe('Слишком много задач в одной генерации');
      expect(error.details).toContain('10201');
    });
  });

  describe('Очередь', () => {
    it('Должен выполнять генерации разных пользователей друг за другом и показывать место в очереди', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      const release = holdCloud(kit);

      const first = await kit.startGeneration.execute(MARIA, 'gpt-covers', covers());
      const second = await kit.startGeneration.execute(IVAN, 'gpt-covers', covers());

      await expect.poll(async () => (await kit.store.findById(first.id))!.status).toBe('running');
      expect(await kit.store.findById(second.id)).toMatchObject({
        status: 'queued',
        queuePosition: 1,
      });

      release();
      await kit.queue.idle();

      const [firstDone, secondDone] = await Promise.all([
        kit.store.findById(first.id),
        kit.store.findById(second.id),
      ]);
      expect(firstDone).toMatchObject({ status: 'completed', queuePosition: null });
      expect(secondDone).toMatchObject({ status: 'completed' });
      expect(secondDone!.startedAt!.getTime()).toBeGreaterThanOrEqual(
        firstDone!.finishedAt!.getTime(),
      );
      expect(kit.saved.map(({ runId }) => runId)).toEqual([first.id, second.id]);
    });

    it('Должен держать у пользователя одну генерацию — и в очереди, и в работе', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      const release = holdCloud(kit);

      await kit.startGeneration.execute(MARIA, 'gpt-covers', covers());
      await kit.startGeneration.execute(IVAN, 'gpt-covers', covers());

      for (const user of [MARIA, IVAN]) {
        const error = await catchError(kit.startGeneration.execute(user, 'nbp-covers', covers()));
        expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
        expect(error.message).toBe('У вас уже есть генерация в очереди или в работе');
      }

      release();
      await kit.queue.idle();
      await expect(kit.run(MARIA, 'gpt-covers', covers())).resolves.toMatchObject({
        status: 'completed',
      });
    });

    it('Должен отвечать 503 и ничего не записывать, пока очередь недоступна', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      kit.queue.available = false;

      const error = await catchError(kit.startGeneration.execute(MARIA, 'gpt-covers', covers()));

      expect(error.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(error.message).toBe('Очередь генераций недоступна');
      expect(error.details).toContain('docker compose up -d');
      expect(await kit.store.findPage({ page: 1, pageSize: 20 })).toMatchObject({ total: 0 });
      expect(kit.storage.keys().filter((key) => key.startsWith('generations/'))).toEqual([]);
    });

    it('Должен снимать генерацию с очереди сразу, не дожидаясь идущей', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png');
      const release = holdCloud(kit);
      await kit.startGeneration.execute(IVAN, 'gpt-covers', covers());
      const queued = await kit.startGeneration.execute(MARIA, 'nbp-covers', covers());

      const stopped = await kit.runner.requestStop(queued.id);

      expect(stopped).toMatchObject({
        status: 'stopped',
        queuePosition: null,
        counts: { skipped: 2 },
      });
      expect(kit.queue.waiting).toEqual([]);
      // базовое изображение снятой генерации больше не нужно
      expect(
        kit.storage.keys().filter((key) => key.startsWith(`generations/${queued.id}`)),
      ).toEqual([]);

      release();
      await kit.queue.idle();
      expect(itemStatuses((await kit.store.findById(queued.id))!)).toEqual(['skipped', 'skipped']);
    });

    it('Должен проваливать ждавшую генерацию, если её набор удалили, пока она стояла в очереди', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      const release = holdCloud(kit);
      await kit.startGeneration.execute(IVAN, 'gpt-covers', covers());
      const queued = await kit.startGeneration.execute(MARIA, 'gpt-covers', covers());

      kit.sets.delete(SET_IDS.photos);
      release();
      await kit.queue.idle();

      expect(await kit.store.findById(queued.id)).toMatchObject({
        status: 'failed',
        error: { message: 'Набор не найден' },
        startedAt: null,
      });
    });

    it('Должен оставлять изображения формы с генерацией и записывать их в папку результатов', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');

      const job = await kit.run(MARIA, 'nbp-covers', covers());
      const [inputKey] = kit.storage
        .keys()
        .filter((key) => key.startsWith(`generations/${job.id}/`));

      // по ним история показывает, что было на входе; место они занимают вместе с результатами
      expect(inputKey).toBeDefined();
      expect(kit.attachRunInputs.execute).toHaveBeenCalledWith(job.id, [
        { name: 'base.png', storageKey: inputKey, mimeType: 'image/png', size: PNG_BYTES.length },
      ]);
      expect(kit.discardEmptyResultRun.execute).toHaveBeenCalledWith(job.id);
      expect(job.resultsFolder).toBe('nbp-covers_run');
    });

    it('Должен запоминать у задачи вход и сохранённый результат — для истории', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png');

      const job = await kit.run(MARIA, 'gpt-covers', covers());

      expect(job).toMatchObject({ prompt: 'Обложка', width: null });
      expect(job.items).toEqual(
        ['a.png', 'b.png'].map((name) => ({
          label: name,
          status: 'done',
          error: null,
          prompt: null,
          sources: [
            { kind: 'input', field: 'baseImage' },
            {
              kind: 'photo',
              setId: SET_IDS.photos,
              setName: 'Осень',
              sourceFolder: 'Исходные фото товара/Поло/Осень',
              photoId: photoIdOf('Осень', name),
              name,
            },
          ],
          resultName: name,
          resultFileId: kit.saved.find((saved) => saved.name === name)!.id,
          resultDeleted: false,
        })),
      );
      expect(new Set(job.items.map(({ resultFileId }) => resultFileId)).size).toBe(2);
    });

    it('Должен проваливать ждавшую генерацию, если для изображений формы не хватило места', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      kit.attachRunInputs.execute.mockRejectedValue(
        new ErrorWithDetails({ message: 'Не хватает места для изображений из формы' }),
      );

      const job = await kit.run(MARIA, 'gpt-covers', covers());

      expect(job).toMatchObject({
        status: 'failed',
        error: { message: 'Не хватает места для изображений из формы' },
        startedAt: null,
      });
      expect(kit.cloud.submit).not.toHaveBeenCalled();
      expect(kit.discardEmptyResultRun.execute).toHaveBeenCalledWith(job.id);
      expect(kit.storage.keys().filter((key) => key.startsWith('generations/'))).toEqual([]);
    });

    it('Должен не ставить в очередь генерацию владельца, которого заблокировали, пока шёл запрос', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      // остановка генераций при блокировке прошла раньше, чем генерация появилась в хранилище
      kit.checkUserActive.execute.mockResolvedValue(false);

      const error = await catchError(kit.startGeneration.execute(MARIA, 'gpt-covers', covers()));
      await kit.queue.idle();

      expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(kit.checkUserActive.execute).toHaveBeenCalledWith(MARIA);
      expect(await kit.store.findPage({ page: 1, pageSize: 20, ownerId: MARIA.id })).toMatchObject({
        items: [{ status: 'stopped' }],
      });
      expect(kit.cloud.submit).not.toHaveBeenCalled();
      expect(kit.storage.keys().filter((key) => key.startsWith('generations/'))).toEqual([]);
    });
  });
});
