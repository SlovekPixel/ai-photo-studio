import { CREATIVE_FUNNEL_RESULTS_SET_ID } from 'constants/gallery';
import { describe, expect, it, vi } from 'vitest';
import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import type {
  ComfyPromptStateType,
  ComfyWorkflowType,
} from '~/modules/generations/domain/types/comfy.type';
import {
  CLOUD_DONE,
  cloudResult,
  createGenerationsKit,
  type GenerationsKitType,
  itemStatuses,
  MARIA,
  PNG_BYTES,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';

const submittedWorkflows = (submit: { mock: { calls: unknown[][] } }) =>
  submit.mock.calls.map(([workflow]) => workflow as ComfyWorkflowType);

/** Workflow задачи по имени загруженного в Cloud файла: задачи идут параллельно, порядок не важен. */
const workflowWith = (workflows: ComfyWorkflowType[], imageName: string) =>
  workflows.find((workflow) =>
    Object.values(workflow).some(({ inputs }) => inputs.image === imageName),
  )!;

const savedNames = (kit: GenerationsKitType) => kit.saved.map(({ name }) => name).sort();

/** Сколько задач Cloud одновременно в работе — по пику одновременных опросов. */
const trackConcurrency = (kit: GenerationsKitType, result: ComfyPromptStateType = CLOUD_DONE) => {
  const peak = { running: 0, max: 0 };
  kit.cloud.getState.mockImplementation(async () => {
    peak.max = Math.max(peak.max, ++peak.running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    peak.running--;

    return result;
  });

  return peak;
};

const covers = { setId: SET_IDS.photos, prompt: 'Обложка', baseImage: uploadedPng() };
const letters = (count: number, extension = 'png') =>
  Array.from({ length: count }, (_, index) => `${String.fromCharCode(97 + index)}.${extension}`);

describe('Сценарии генерации', () => {
  describe('NBP в Comfy Cloud: задача на фото, ветка шаблона — как в пакете Python-версии', () => {
    it('Обложки: 5 задач сразу, база грузится один раз, результат — <имя фото>_00001_.png', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', ...letters(6));
      const peak = trackConcurrency(kit);

      const job = await kit.run(MARIA, 'nbp-covers', covers);

      expect(peak.max).toBe(5);
      // база + 6 фото
      expect(kit.cloud.uploadImage).toHaveBeenCalledTimes(7);
      const workflows = submittedWorkflows(kit.cloud.submit);
      // e.png — пятая: в Python-версии она открывала второй пакет, то есть шла по первой ветке
      const fifth = workflowWith(workflows, 'cloud-e.png');
      expect(fifth['22']!.inputs.image).toBe('cloud-e.png');
      expect(fifth['87']!.inputs.aspect_ratio).toBe('auto');
      expect(fifth['51']!.inputs.image).toMatch(/^cloud-input_\d{8}_\d{6}_[\da-f]{8}\.png$/);
      expect(workflowWith(workflows, 'cloud-b.png')['27']!.inputs.image).toBe('cloud-b.png');
      expect(savedNames(kit)).toEqual(letters(6).map((name) => `${name[0]}_00001_.png`));
      expect(kit.saved[0]).toMatchObject({ runId: job.id, data: PNG_BYTES });
      expect(job).toMatchObject({ status: 'completed', resultsFolder: 'nbp-covers_run' });
      expect(itemStatuses(job)).toEqual(Array(6).fill('done'));
    });

    it('Обложки: одинаковые имена с разным расширением нумеруются, а не затирают друг друга', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.jpg', 'a.png');

      await kit.run(MARIA, 'nbp-covers', covers);

      expect(savedNames(kit)).toEqual(['a_00001_.png', 'a_00002_.png']);
    });

    it('Адаптив воронки: результаты — в наборе 2, в подпапках по именам фото набора 1', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.models, 'Модели', 'm1.png', 'm2.png');
      kit.markAsWbSet(SET_IDS.models);
      kit.addSet(SET_IDS.refs, 'Референсы', 'r1.png', 'r2.png', 'r3.png', 'r4.png', 'r5.png');

      const job = await kit.run(MARIA, 'nbp-funnel-adaptive', {
        firstSetId: SET_IDS.models,
        secondSetId: SET_IDS.refs,
        prompt: 'Адаптив',
      });

      expect(job.items).toHaveLength(10);
      expect(job.items.map(({ label }) => label).slice(0, 2)).toEqual([
        'm1.png + r1.png',
        'm1.png + r2.png',
      ]);
      // каждый файл грузится один раз на генерацию
      expect(kit.cloud.uploadImage).toHaveBeenCalledTimes(7);
      // r5 — пятая во втором наборе: первая ветка второго пакета
      const withR5 = submittedWorkflows(kit.cloud.submit).filter(
        (workflow) => workflow['22']?.inputs.image === 'cloud-r5.png',
      );
      expect(withR5.map((workflow) => workflow['80']!.inputs.image).sort()).toEqual([
        'cloud-m1.png',
        'cloud-m2.png',
      ]);
      expect(job.resultsSet).toEqual({ id: SET_IDS.refs, name: 'Референсы' });
      expect(savedNames(kit)).toContain('m2/r5_00001_.png');
      expect(job.status).toBe('completed');
    });

    it('Воронка: промпт на задачу, первое фото напрямую, результаты в автоматическом наборе', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(CREATIVE_FUNNEL_RESULTS_SET_ID, 'Креативная воронка / Результаты');

      const job = await kit.run(MARIA, 'nbp-funnel', {
        prompts: 'один\n\nдва\n\nтри\n\nчетыре\n\nпять',
        firstImage: uploadedPng(),
      });

      expect(kit.cloud.uploadImage).toHaveBeenCalledTimes(1);
      const workflows = submittedWorkflows(kit.cloud.submit);
      expect(workflows).toHaveLength(5);
      // «пять» — пятый промпт: первая ветка второго пакета
      const fifth = workflows.find((workflow) => workflow['787']?.inputs.prompt === 'пять')!;
      expect(fifth).not.toHaveProperty('768');
      expect(fifth['787']!.inputs.images).toEqual(['766', 0]);
      expect(workflows.some((workflow) => workflow['794']?.inputs.prompt === 'четыре')).toBe(true);
      expect(job.items.map(({ label }) => label)).toEqual(['один', 'два', 'три', 'четыре', 'пять']);
      expect(savedNames(kit)).toEqual([1, 2, 3, 4, 5].map((n) => `funnel_0000${n}_.png`));
      expect(job.resultsSet).toEqual({
        id: CREATIVE_FUNNEL_RESULTS_SET_ID,
        name: 'Креативная воронка / Результаты',
      });
    });

    it('Кончились кредиты — генерация сразу останавливается, остальное не запускается', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', ...letters(6));
      kit.cloud.getState.mockResolvedValue({
        phase: 'failed',
        error: createComfyError('insufficient-credits', 'Payment Required'),
      });

      const job = await kit.run(MARIA, 'nbp-covers', covers);

      expect(kit.cloud.submit).toHaveBeenCalledTimes(5);
      expect(job.status).toBe('failed');
      expect(job.error).toEqual({
        message: 'На аккаунте Comfy закончились кредиты',
        details:
          'Пополните баланс на platform.comfy.org и запустите генерацию снова\nPayment Required',
      });
      expect(itemStatuses(job)).toEqual([...Array(5).fill('failed'), 'skipped']);
    });

    it('Cloud недоступен — генерация прерывается с понятной причиной', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Воронки');
      kit.cloud.uploadImage.mockRejectedValue(createComfyError('cloud-unavailable', 'ENOTFOUND'));

      const job = await kit.run(MARIA, 'nbp-funnel', {
        prompts: 'один\n\nдва',
        setId: SET_IDS.photos,
        firstImage: uploadedPng(),
      });

      expect(job.status).toBe('failed');
      expect(job.error?.message).toBe('Comfy Cloud недоступен');
      expect(itemStatuses(job)).toEqual(['failed', 'failed']);
      expect(kit.cloud.submit).not.toHaveBeenCalled();
    });
  });

  describe('GPT и SeedVR2 в Comfy Cloud', () => {
    it('Обложки GPT: 5 задач сразу, база грузится один раз, результат — под именем исходника', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(
        SET_IDS.photos,
        'Осень',
        'b.jpg',
        ...letters(7).filter((name) => name !== 'b.png'),
      );
      const peak = trackConcurrency(kit, { phase: 'done', result: cloudResult('11') });

      const job = await kit.run(MARIA, 'gpt-covers', { ...covers, prompt: 'Перекрась' });

      expect(peak.max).toBe(5);
      expect(job.status).toBe('completed');
      expect(itemStatuses(job)).toEqual(Array(7).fill('done'));
      // база + 7 фото
      expect(kit.cloud.uploadImage).toHaveBeenCalledTimes(8);
      const workflow = submittedWorkflows(kit.cloud.submit)[0]!;
      expect(workflow['6']!.inputs.prompt).toBe('Перекрась');
      // seed — свой у каждой задачи, от 1 до 10000
      const seeds = submittedWorkflows(kit.cloud.submit).map(({ 6: gpt }) => gpt!.inputs.seed);
      for (const seed of seeds)
        expect(seed).toSatisfy((value) => Number(value) >= 1 && Number(value) <= 10_000);
      expect(new Set(seeds).size).toBeGreaterThan(1);
      expect(workflow['10']!.inputs.image).toMatch(/^cloud-[a-g]\.(png|jpg)$/);
      expect(kit.cloud.download).toHaveBeenCalledWith(
        { filename: 'out.png', subfolder: '', type: 'output' },
        expect.any(AbortSignal),
      );
      expect(savedNames(kit)).toContain('b.jpg');
    });

    it('Адаптив воронки GPT: результаты — в наборе 1, в подпапках по именам его фото', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.models, 'Модели', 'm1.png', 'm2.png');
      kit.markAsWbSet(SET_IDS.models);
      kit.addSet(SET_IDS.refs, 'Референсы', 'r1.png', 'r2.png', 'r3.png');
      kit.cloud.getState.mockResolvedValue({ phase: 'done', result: cloudResult('11') });

      const job = await kit.run(MARIA, 'gpt-funnel-adaptive', {
        firstSetId: SET_IDS.models,
        secondSetId: SET_IDS.refs,
        prompt: 'Адаптив',
      });

      expect(job.items.map(({ label }) => label)).toEqual([
        'm1.png + r1.png',
        'm1.png + r2.png',
        'm1.png + r3.png',
        'm2.png + r1.png',
        'm2.png + r2.png',
        'm2.png + r3.png',
      ]);
      expect(savedNames(kit)).toEqual([
        'm1/r1.png',
        'm1/r2.png',
        'm1/r3.png',
        'm2/r1.png',
        'm2/r2.png',
        'm2/r3.png',
      ]);
      expect(kit.cloud.uploadImage).toHaveBeenCalledTimes(5);
      expect(job.resultsSet).toEqual({ id: SET_IDS.models, name: 'Модели' });
    });

    it('Обложки Seedream: база — image_1, фото — image_2, промпт — в узле Seedream', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.jpg');
      kit.cloud.getState.mockResolvedValue({ phase: 'done', result: cloudResult('4') });

      const job = await kit.run(MARIA, 'seedream-covers', { ...covers, prompt: 'Обложка' });

      expect(job.status).toBe('completed');
      expect(itemStatuses(job)).toEqual(['done', 'done']);
      const workflow = submittedWorkflows(kit.cloud.submit)[0]!;
      expect(workflow['1']!.class_type).toBe('ByteDanceSeedreamNodeV3');
      expect(workflow['1']!.inputs).toMatchObject({ prompt: 'Обложка' });
      expect(workflow['1']!.inputs['model.seed']).toEqual(expect.any(Number));
      expect(workflow['5']!.inputs.image).toMatch(/^cloud-/);
      expect(workflow['6']!.inputs.image).toMatch(/^cloud-[ab]\.(png|jpg)$/);
      expect(savedNames(kit)).toEqual(['a.png', 'b.jpg']);
      expect(job.items[0]!.sources[0]).toMatchObject({ kind: 'input', field: 'baseImage' });
    });

    it('Адаптив воронки Seedream: каждое фото набора 1 с каждым фото набора 2', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.models, 'Модели', 'm1.png', 'm2.png');
      kit.markAsWbSet(SET_IDS.models);
      kit.addSet(SET_IDS.refs, 'Референсы', 'r1.png');
      kit.cloud.getState.mockResolvedValue({ phase: 'done', result: cloudResult('4') });

      const job = await kit.run(MARIA, 'seedream-funnel-adaptive', {
        firstSetId: SET_IDS.models,
        secondSetId: SET_IDS.refs,
        prompt: 'Адаптив',
      });

      expect(job.items.map(({ label }) => label)).toEqual(['m1.png + r1.png', 'm2.png + r1.png']);
      expect(savedNames(kit)).toEqual(['m1/r1.png', 'm2/r1.png']);
      expect(job.resultsSet).toEqual({ id: SET_IDS.models, name: 'Модели' });
      const [workflow] = submittedWorkflows(kit.cloud.submit);
      expect(workflow!['5']!.inputs.image).toBe('cloud-m1.png');
      expect(workflow!['6']!.inputs.image).toBe('cloud-r1.png');
    });

    it('Ошибка одной задачи не мешает остальным', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png', 'c.png');
      kit.cloud.getState
        .mockResolvedValueOnce({
          phase: 'failed',
          error: createComfyError('execution-failed', 'OOM'),
        })
        .mockResolvedValue({ phase: 'done', result: cloudResult('91') });

      const job = await kit.run(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        width: 3000,
      });

      expect(job.status).toBe('completed');
      expect(itemStatuses(job).filter((status) => status === 'done')).toHaveLength(2);
      expect(itemStatuses(job).filter((status) => status === 'failed')).toHaveLength(1);
      expect(submittedWorkflows(kit.cloud.submit)[0]!['83']!.inputs.value).toBe(3000);
    });

    it('Неверный ключ — новые задачи не запускаются, запущенные доходят до конца', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(
        SET_IDS.photos,
        'Осень',
        ...Array.from({ length: 10 }, (_, index) => `${index}.png`),
      );
      kit.cloud.submit.mockRejectedValue(createComfyError('api-key-invalid', 'HTTP 401'));

      const job = await kit.run(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        width: 3000,
      });

      expect(job.status).toBe('failed');
      expect(job.error?.message).toBe('API-ключ Comfy неверный или отозван');
      expect(kit.cloud.submit).toHaveBeenCalledTimes(5);
      expect(itemStatuses(job).filter((status) => status === 'skipped')).toHaveLength(5);
    });

    it('Пустой файл результата — ошибка задачи, а не пустой файл в наборе', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      kit.cloud.getState.mockResolvedValue({ phase: 'done', result: cloudResult('91') });
      kit.cloud.download.mockResolvedValue(Buffer.alloc(0));

      const job = await kit.run(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        width: 3000,
      });

      expect(job.items[0]).toMatchObject({
        status: 'failed',
        error: { message: 'ComfyUI не вернул изображение' },
      });
      expect(kit.saveResultFile.execute).not.toHaveBeenCalled();
    });

    it('Не сохранился результат (кончилось место) — ошибка задачи с причиной от галереи', async () => {
      const kit = await createGenerationsKit();
      kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
      kit.cloud.getState.mockResolvedValue({ phase: 'done', result: cloudResult('91') });
      kit.saveResultFile.execute.mockRejectedValue(
        Object.assign(new Error('Не хватает места для результата'), { name: 'ErrorWithDetails' }),
      );

      const job = await kit.run(MARIA, 'seedvr2-upscale', {
        setId: SET_IDS.photos,
        width: 3000,
      });

      expect(job.items[0]).toMatchObject({ status: 'failed' });
    });
  });

  it('Мягкая остановка: запущенные задачи дорабатывают, новые не начинаются', async () => {
    const kit = await createGenerationsKit();
    kit.addSet(SET_IDS.photos, 'Осень', ...letters(7));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    kit.cloud.getState.mockImplementation(async () => {
      await gate;

      return { phase: 'done', result: cloudResult('91') };
    });

    const started = await kit.startGeneration.execute(MARIA, 'seedvr2-upscale', {
      setId: SET_IDS.photos,
      width: 3000,
    });
    await vi.waitFor(() => expect(kit.cloud.getState).toHaveBeenCalledTimes(5));

    await expect(kit.runner.requestStop(started.id)).resolves.toMatchObject({ status: 'stopping' });
    release();
    await kit.queue.idle();

    const job = (await kit.store.findById(started.id))!;
    expect(job.status).toBe('stopped');
    expect(itemStatuses(job)).toEqual([...Array(5).fill('done'), 'skipped', 'skipped']);
    expect(job.finishedAt).toBeInstanceOf(Date);
  });
});
