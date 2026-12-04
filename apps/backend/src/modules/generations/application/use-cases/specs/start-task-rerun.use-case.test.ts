import { HttpStatus } from '@nestjs/common';
import type { GenerationWorkflowName } from 'constants/generations';
import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import type { DeleteRunFilesUseCase } from '~/modules/gallery/application/use-cases/delete-run-files.use-case';
import { DeleteGenerationUseCase } from '~/modules/generations/application/use-cases/delete-generation.use-case';
import { StartTaskRerunUseCase } from '~/modules/generations/application/use-cases/start-task-rerun.use-case';
import { storedImagesOf } from '~/modules/generations/domain/rules/stored-input.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import type { GenerationRequestsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  ADMIN,
  createGenerationsKit,
  type GenerationsKitType,
  holdCloud,
  IVAN,
  MARIA,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const NEW_PROMPT = 'Новый промпт для одной задачи';

const covers = { setId: SET_IDS.photos, prompt: 'Обложка', baseImage: uploadedPng() };
const adaptive = {
  firstSetId: SET_IDS.models,
  secondSetId: SET_IDS.refs,
  prompt: 'Адаптив',
};

const submitted = (kit: GenerationsKitType) =>
  kit.cloud.submit.mock.calls.map(([workflow]) => workflow as ComfyWorkflowType);

/** Workflow с новым промптом, вернувший прежний: так видно, что больше ничего не поменялось. */
const withPrompt = (workflow: ComfyWorkflowType, from: string, to: string): ComfyWorkflowType =>
  JSON.parse(JSON.stringify(workflow).replaceAll(from, to)) as ComfyWorkflowType;

/** Поля seed во всех узлах: у Nano Banana и GPT — seed, у Seedream — model.seed. */
const SEED_INPUTS = ['seed', 'model.seed'];

const seedsOf = (workflow: ComfyWorkflowType) =>
  Object.values(workflow).flatMap(({ inputs }) =>
    SEED_INPUTS.filter((name) => name in inputs).map((name) => inputs[name]),
  );

/** Workflow без seed: он случайный у каждой задачи и каждого перезапуска. */
const withoutSeeds = (workflow: ComfyWorkflowType): ComfyWorkflowType =>
  Object.fromEntries(
    Object.entries(workflow).map(([id, node]) => [
      id,
      {
        ...node,
        inputs: Object.fromEntries(
          Object.entries(node.inputs).filter(([name]) => !SEED_INPUTS.includes(name)),
        ),
      },
    ]),
  );

const caught = async (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as ErrorWithDetails,
  );

/** Набор фото, исходная генерация Марии и перезапуск её задач. */
const setup = async <W extends GenerationWorkflowName>(
  workflow: W,
  request: GenerationRequestsType[W],
) => {
  const kit = await createGenerationsKit();
  kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png');
  kit.addSet(SET_IDS.models, 'Модели', 'm1.png', 'm2.png');
  kit.markAsWbSet(SET_IDS.models);
  kit.addSet(SET_IDS.refs, 'Референсы', 'r1.png', 'r2.png', 'r3.png', 'r4.png', 'r5.png');
  const source = await kit.run(MARIA, workflow, request);
  const startRerun = new StartTaskRerunUseCase(kit.store, kit.startGeneration);

  /** Перезапускает задачи и ждёт, пока очередь опустеет. */
  const rerun = async (
    jobId: string,
    itemIndexes: number | number[],
    { who = MARIA, prompt = NEW_PROMPT } = {},
  ) => {
    const { job } = await startRerun.execute(who, jobId, {
      itemIndexes: Array.isArray(itemIndexes) ? itemIndexes : [itemIndexes],
      prompt,
    });
    await kit.queue.idle();

    return (await kit.store.findById(job.id))!;
  };

  return { kit, source, startRerun, rerun };
};

describe('Перезапуск задач с другим промптом', () => {
  it.each([
    // у обложек NBP первая ветка — с соотношением сторон «auto», остальные — «3:4»
    { workflow: 'nbp-covers', request: covers, itemIndex: 0 },
    { workflow: 'gpt-covers', request: covers, itemIndex: 1 },
    // m2 + r2: ветка — по номеру фото набора 2 (1), а не по номеру задачи (6)
    { workflow: 'nbp-funnel-adaptive', request: adaptive, itemIndex: 6 },
    { workflow: 'gpt-funnel-adaptive', request: adaptive, itemIndex: 3 },
    { workflow: 'seedream-covers', request: covers, itemIndex: 1 },
    { workflow: 'seedream-funnel-adaptive', request: adaptive, itemIndex: 4 },
    {
      workflow: 'nbp-funnel',
      request: {
        setId: SET_IDS.photos,
        prompts: 'один\n\nдва\n\nтри',
        firstImage: uploadedPng(),
        secondImage: uploadedPng(),
      },
      itemIndex: 2,
    },
  ] as const)(
    '$workflow: та же задача тем же workflow — меняются только промпт и seed',
    async ({ workflow, request, itemIndex }) => {
      const { kit, source, rerun } = await setup(workflow, request);
      const sourceWorkflows = submitted(kit);
      const oldPrompt = source.items[itemIndex]!.prompt ?? source.prompt!;

      const job = await rerun(source.id, itemIndex);

      const rerunWorkflow = submitted(kit).at(-1)!;
      expect(JSON.stringify(rerunWorkflow)).toContain(NEW_PROMPT);
      expect(sourceWorkflows.map(withoutSeeds)).toContainEqual(
        withoutSeeds(withPrompt(rerunWorkflow, NEW_PROMPT, oldPrompt)),
      );
      // seed — новый случайный, от 1 до 10000
      const [seed] = seedsOf(rerunWorkflow);
      expect(seedsOf(rerunWorkflow)).toHaveLength(1);
      expect(seed).toBeGreaterThanOrEqual(1);
      expect(seed).toBeLessThanOrEqual(10_000);
      expect(job).toMatchObject({ workflow, status: 'completed', counts: { total: 1, done: 1 } });
      // вход — тот же, что у исходной задачи
      expect(job.items[0]).toMatchObject({
        label: source.items[itemIndex]!.label,
        sources: source.items[itemIndex]!.sources,
      });
    },
  );

  it('Должен класть новый результат в папку исходной генерации рядом с прежним', async () => {
    const { kit, source, rerun } = await setup('nbp-covers', covers);

    const job = await rerun(source.id, 1);

    expect(job).toMatchObject({
      prompt: NEW_PROMPT,
      rerunOf: { jobId: source.id, itemIndexes: [1] },
      resultsRunId: source.id,
      resultsFolder: source.resultsFolder,
      resultsSet: { id: SET_IDS.photos, name: 'Осень' },
    });
    expect(kit.saved.at(-1)).toMatchObject({ runId: source.id, name: 'b_00002_.png' });
    expect(job.items[0]).toMatchObject({
      resultName: 'b_00002_.png',
      resultFileId: kit.saved.at(-1)!.id,
    });
    // базовое изображение — тот же файл исходной генерации, за ней же и числится
    expect(storedImagesOf(job.input)).toEqual(storedImagesOf(source.input));
    expect(kit.attachRunInputs.execute).toHaveBeenCalledOnce();
    expect(kit.createResultRun.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ runId: source.id, ownerId: MARIA.id, startedAt: source.startedAt }),
    );

    // перезапуск перезапуска — снова та же задача исходной генерации, следующий номер
    const again = await rerun(job.id, 0, { prompt: 'Ещё раз' });
    expect(again).toMatchObject({
      rerunOf: { jobId: source.id, itemIndexes: [1] },
      resultsRunId: source.id,
    });
    expect(kit.saved.at(-1)).toMatchObject({ runId: source.id, name: 'b_00003_.png' });
  });

  it('Должен перезапускать выбранные задачи одной генерацией — по порядку задач, со своим названием', async () => {
    const { kit, source, rerun } = await setup('nbp-covers', covers);

    const job = await rerun(source.id, [1, 0, 1]);

    expect(job).toMatchObject({
      rerunOf: { jobId: source.id, itemIndexes: [0, 1] },
      counts: { total: 2, done: 2 },
      resultsRunId: source.id,
    });
    expect(job.name).toMatch(/^maria_\d{2}\.\d{2}\.\d{4}_\d+$/);
    expect(job.items.map(({ label, resultName }) => [label, resultName])).toEqual([
      ['a.png', 'a_00002_.png'],
      ['b.png', 'b_00002_.png'],
    ]);
    expect(kit.saved.slice(-2).map(({ name }) => name)).toEqual(['a_00002_.png', 'b_00002_.png']);

    // перезапуск перезапуска: его задача 2 — задача 2 исходной генерации
    const again = await rerun(job.id, 1, { prompt: 'Ещё раз' });
    expect(again.rerunOf).toEqual({ jobId: source.id, itemIndexes: [1] });
    expect(kit.saved.at(-1)).toMatchObject({ runId: source.id, name: 'b_00003_.png' });
  });

  it('Должен у GPT ставить номер перед расширением, как у повторов', async () => {
    const { kit, source, rerun } = await setup('gpt-covers', covers);

    await rerun(source.id, 0);

    expect(kit.saved.map(({ name }) => name)).toEqual(['a.png', 'b.png', 'a_2.png']);
  });

  it('Должен давать перезапускать только автору генерации и администратору', async () => {
    const { source, startRerun, rerun } = await setup('nbp-covers', covers);

    const error = await caught(
      startRerun.execute(IVAN, source.id, { itemIndexes: [0], prompt: NEW_PROMPT }),
    );
    expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    expect(error.message).toBe('Перезапускать задачи генерации может её автор или администратор');

    await expect(rerun(source.id, 0, { who: ADMIN })).resolves.toMatchObject({
      status: 'completed',
      ownerLogin: 'admin',
    });
  });

  it('Должен не перезапускать задачи идущей генерации и апскейла', async () => {
    const kit = await createGenerationsKit();
    kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
    const startRerun = new StartTaskRerunUseCase(kit.store, kit.startGeneration);
    const upscale = await kit.run(MARIA, 'seedvr2-upscale', {
      setId: SET_IDS.photos,
      width: 3000,
    });
    const release = holdCloud(kit);
    const running = await kit.startGeneration.execute(IVAN, 'nbp-covers', covers);

    const active = await caught(
      startRerun.execute(ADMIN, running.id, { itemIndexes: [0], prompt: NEW_PROMPT }),
    );
    const noPrompt = await caught(
      startRerun.execute(MARIA, upscale.id, { itemIndexes: [0], prompt: NEW_PROMPT }),
    );
    release();
    await kit.queue.idle();

    expect(active.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(active.message).toBe('Генерация ещё не закончилась');
    expect(noPrompt.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(noPrompt.message).toBe('У этого сценария нет промпта — перезапускать с другим нечего');
  });

  it('Должен объяснять, что фото задачи уже удалили из набора', async () => {
    const { kit, source, startRerun } = await setup('nbp-covers', covers);
    const set = kit.sets.get(SET_IDS.photos)!;
    kit.sets.set(SET_IDS.photos, {
      ...set,
      photos: set.photos.filter(({ name }) => name !== 'b.png'),
    });

    const error = await caught(
      startRerun.execute(MARIA, source.id, { itemIndexes: [1], prompt: NEW_PROMPT }),
    );

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.message).toBe('Фото «b.png» больше нет в наборе «Осень»');
  });

  it('Должен при удалении перезапуска из истории убирать только его результат', async () => {
    const { kit, source, rerun } = await setup('nbp-covers', covers);
    const job = await rerun(source.id, 0);
    const deleteResultRun = mock<DeleteResultRunUseCase>();
    const deleteRunFiles = mock<DeleteRunFilesUseCase>();
    const deleteGeneration = new DeleteGenerationUseCase(
      kit.store,
      kit.storage,
      deleteResultRun,
      deleteRunFiles,
    );

    await deleteGeneration.execute(job.id, MARIA);

    expect(deleteResultRun.execute).not.toHaveBeenCalled();
    expect(deleteRunFiles.execute).toHaveBeenCalledWith(source.id, [job.items[0]!.resultFileId]);
    // изображения формы — исходной генерации: перезапуск их не удаляет
    expect(kit.storage.keys().some((key) => key.startsWith(`generations/${source.id}/`))).toBe(
      true,
    );
  });
});
