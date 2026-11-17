import { HttpStatus } from '@nestjs/common';
import type { GenerationEditWorkflowName } from 'constants/generations';
import type { AuthUserType } from 'types/auth';
import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import type { DeleteRunFilesUseCase } from '~/modules/gallery/application/use-cases/delete-run-files.use-case';
import { DeleteGenerationUseCase } from '~/modules/generations/application/use-cases/delete-generation.use-case';
import { StartResultEditUseCase } from '~/modules/generations/application/use-cases/start-result-edit.use-case';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import {
  ADMIN,
  createGenerationsKit,
  type GenerationsKitType,
  holdCloud,
  IVAN,
  MARIA,
  PNG_BYTES,
  SET_IDS,
  uploadedPng,
} from '~/modules/generations/specs/generations-test-kit';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const covers = { setId: SET_IDS.photos, prompt: 'Обложка', baseImage: uploadedPng() };

/** Генерация обложек Марии по двум фото и инструмент правки поверх того же набора. */
const setup = async () => {
  const kit = await createGenerationsKit();
  kit.addSet(SET_IDS.photos, 'Осень', 'a.png', 'b.png');
  const covered = await kit.run(MARIA, 'nbp-covers', covers);
  const startEdit = new StartResultEditUseCase(kit.store, kit.startGeneration);
  const fileOf = (name: string) => kit.saved.find((result) => result.name === name)!;

  /** Ставит правку в очередь и ждёт её окончания. */
  const edit = async (
    fileId: string,
    {
      who = MARIA,
      workflow = 'nbp-edit',
      prompt = 'убери надпись',
    }: { who?: AuthUserType; workflow?: GenerationEditWorkflowName; prompt?: string } = {},
  ) => {
    const job = await startEdit.execute(who, workflow, { runId: covered.id, fileId, prompt });
    await kit.queue.idle();

    return (await kit.store.findById(job.id))!;
  };

  return { kit, covered, startEdit, fileOf, edit };
};

const caught = async (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as ErrorWithDetails,
  );

const lastWorkflow = (kit: GenerationsKitType) =>
  kit.cloud.submit.mock.calls.at(-1)![0] as ComfyWorkflowType;

describe('Точечная правка результата', () => {
  it('Должен класть правку в папку той же генерации рядом с исходным, не трогая его', async () => {
    const { kit, covered, fileOf, edit } = await setup();
    const source = fileOf('a_00001_.png');

    const job = await edit(source.id);

    expect(job).toMatchObject({
      workflow: 'nbp-edit',
      status: 'completed',
      prompt: 'убери надпись',
      // папка и набор — правимой генерации: новой папки в results/ нет
      resultsRunId: covered.id,
      resultsFolder: 'nbp-covers_run',
      resultsSet: { id: SET_IDS.photos, name: 'Осень' },
      counts: { total: 1, done: 1 },
    });
    expect(job.items).toEqual([
      expect.objectContaining({
        label: 'a_00001_.png',
        resultName: 'a_00001_edit1.png',
        resultFileId: kit.saved.at(-1)!.id,
        sources: [
          {
            kind: 'result',
            setId: SET_IDS.photos,
            setName: 'Осень',
            runId: covered.id,
            fileId: source.id,
            name: 'a_00001_.png',
          },
        ],
      }),
    ]);
    expect(kit.saved.at(-1)).toMatchObject({ runId: covered.id, name: 'a_00001_edit1.png' });
    expect(kit.createResultRun.execute).toHaveBeenCalledTimes(1);
    // исходный результат на месте
    expect(kit.storage.objects.get(source.storageKey)?.data).toEqual(PNG_BYTES);
  });

  it('Должен отправлять в модель сам результат с промптом и нумеровать правки по порядку', async () => {
    const { kit, fileOf, edit } = await setup();

    await edit(fileOf('b_00001_.png').id, { prompt: 'сделай фон светлее' });
    const nbp = lastWorkflow(kit);
    expect(nbp['766']!.inputs.image).toBe('cloud-b_00001_.png');
    expect(nbp['787']!.inputs).toMatchObject({
      prompt: 'сделай фон светлее',
      aspect_ratio: 'auto',
    });

    // правка правки — следующий номер того же результата
    await edit(fileOf('b_00001_edit1.png').id, { workflow: 'gpt-edit' });
    expect(lastWorkflow(kit)['9']!.inputs.image).toBe('cloud-b_00001_edit1.png');
    expect(kit.saved.map(({ name }) => name)).toEqual([
      'a_00001_.png',
      'b_00001_.png',
      'b_00001_edit1.png',
      'b_00001_edit2.png',
    ]);
  });

  it('Должен давать править только автору генерации и администратору', async () => {
    const { fileOf, startEdit, covered, edit } = await setup();
    const fileId = fileOf('a_00001_.png').id;

    const error = await caught(
      startEdit.execute(IVAN, 'nbp-edit', { runId: covered.id, fileId, prompt: 'чужое' }),
    );
    expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    expect(error.message).toBe('Править результаты генерации может её автор или администратор');

    await expect(edit(fileId, { who: ADMIN })).resolves.toMatchObject({ status: 'completed' });
  });

  it('Должен не править результаты идущей генерации', async () => {
    const kit = await createGenerationsKit();
    kit.addSet(SET_IDS.photos, 'Осень', 'a.png');
    const release = holdCloud(kit);
    const running = await kit.startGeneration.execute(MARIA, 'nbp-covers', covers);
    const startEdit = new StartResultEditUseCase(kit.store, kit.startGeneration);

    const error = await caught(
      startEdit.execute(ADMIN, 'nbp-edit', {
        runId: running.id,
        fileId: '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa',
        prompt: 'рано',
      }),
    );
    release();
    await kit.queue.idle();

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error.message).toBe('Генерация ещё не закончилась');
  });

  it('Должен объяснять, что результата для правки уже нет', async () => {
    const { kit, startEdit, covered } = await setup();

    const error = await caught(
      startEdit.execute(MARIA, 'nbp-edit', {
        runId: covered.id,
        fileId: '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa',
        prompt: 'поправь',
      }),
    );

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error).toMatchObject({
      message: 'Результат для правки не найден',
      details: 'Его удалили из папки генерации',
    });
    expect(kit.cloud.submit).toHaveBeenCalledTimes(2);
  });

  it('Должен при удалении правки из истории убирать только её файл, а не папку правимой генерации', async () => {
    const { kit, covered, fileOf, edit } = await setup();
    const job = await edit(fileOf('a_00001_.png').id);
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
    expect(deleteRunFiles.execute).toHaveBeenCalledWith(covered.id, [job.items[0]!.resultFileId]);
    await expect(kit.store.findById(job.id)).resolves.toBeNull();

    // а правимую генерацию удаляют целиком, вместе с папкой
    await deleteGeneration.execute(covered.id, MARIA);
    expect(deleteResultRun.execute).toHaveBeenCalledWith(covered.id);
  });
});
