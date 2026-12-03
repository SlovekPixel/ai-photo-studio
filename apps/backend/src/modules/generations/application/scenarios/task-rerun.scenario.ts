import { BadRequestException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { GenerationModelVersion } from 'constants/generations';
import type { GenerationSourceType, GenerationWorkflowType } from 'types/generations';
import { GetResultRunFileNamesUseCase } from '~/modules/gallery/application/use-cases/get-result-run-file-names.use-case';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import type { GenerationPlanType } from '~/modules/generations/application/scenarios/generation-scenario.type';
import {
  type CloudImageSourceType,
  CloudTaskService,
} from '~/modules/generations/application/services/cloud-task.service';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import { toRerunResultName } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import type { RerunInputType } from '~/modules/generations/domain/types/generation-input.type';
import { GPT_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/gpt-pair.workflow';
import {
  buildNbpCoversWorkflow,
  nbpCoversSaveNode,
} from '~/modules/generations/domain/workflows/nbp-covers.workflow';
import {
  buildNbpFunnelAdaptiveWorkflow,
  nbpFunnelAdaptiveSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel-adaptive.workflow';
import {
  buildNbpFunnelWorkflow,
  nbpFunnelSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel.workflow';
import type { PairWorkflowType } from '~/modules/generations/domain/workflows/pair-workflow.type';
import { SEEDREAM_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/seedream-pair.workflow';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** Как сценарий собирает задачу: изображения — в порядке её входа, ветка — по номеру задачи. */
interface TaskRecipeType {
  build: (
    imageNames: string[],
    prompt: string,
    model?: GenerationModelVersion,
  ) => ComfyWorkflowType;
  saveNodeId: string;
}

/** GPT и Seedream: одна пара изображений на задачу, веток нет. */
const pairRecipe = (pair: PairWorkflowType) => (): TaskRecipeType => ({
  build: ([firstImageName, secondImageName], prompt, model) =>
    pair.build({
      firstImageName: firstImageName!,
      secondImageName: secondImageName!,
      prompt,
      seed: randomGenerationSeed(),
      model,
    }),
  saveNodeId: pair.saveNodeId,
});

/**
 * Сборка одной задачи каждого сценария с промптом — теми же сборщиками и по той же ветке шаблона,
 * что и в его сценарии (nbp-covers.scenario.ts и др.); seed — новый, чтобы вышел новый вариант. Тест сверяет:
 * с прежним промптом перезапуск отправляет в Cloud тот же workflow, что и исходная задача, кроме seed.
 */
const TASK_RECIPES: Partial<Record<GenerationWorkflowType, (taskIndex: number) => TaskRecipeType>> =
  {
    'nbp-covers': (taskIndex) => {
      const branch = nbpBranchOf(taskIndex);

      return {
        build: ([baseImageName, photoImageName], prompt, model) =>
          buildNbpCoversWorkflow({
            baseImageName: baseImageName!,
            photoImageName: photoImageName!,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpCoversSaveNode(branch),
      };
    },
    'nbp-funnel-adaptive': (taskIndex) => {
      const branch = nbpBranchOf(taskIndex);

      return {
        build: ([firstImageName, secondImageName], prompt, model) =>
          buildNbpFunnelAdaptiveWorkflow({
            firstImageName: firstImageName!,
            secondImageName: secondImageName!,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpFunnelAdaptiveSaveNode(branch),
      };
    },
    'nbp-funnel': (taskIndex) => {
      const branch = nbpBranchOf(taskIndex);

      return {
        build: ([firstImageName, secondImageName], prompt, model) =>
          buildNbpFunnelWorkflow({
            firstImageName: firstImageName!,
            secondImageName: secondImageName ?? null,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpFunnelSaveNode(branch),
      };
    },
    'gpt-covers': pairRecipe(GPT_PAIR_WORKFLOW),
    'gpt-funnel-adaptive': pairRecipe(GPT_PAIR_WORKFLOW),
    'seedream-covers': pairRecipe(SEEDREAM_PAIR_WORKFLOW),
    'seedream-funnel-adaptive': pairRecipe(SEEDREAM_PAIR_WORKFLOW),
  };

/**
 * Перезапуск задач закончившейся генерации с другим промптом: тот же сценарий, те же фото наборов
 * и изображения формы, та же ветка шаблона у каждой задачи. Задачи и их вход берутся из истории исходной
 * генерации, новые результаты ложатся в её папку под свободными именами — рядом с прежними, по правилам сценария.
 */
@Injectable()
export class TaskRerunScenario {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
    private readonly getRunFileNames: GetResultRunFileNamesUseCase,
  ) {}

  async prepare(
    workflow: GenerationWorkflowType,
    { rerun, prompt, model, ...images }: RerunInputType,
  ): Promise<GenerationPlanType> {
    const recipe = TASK_RECIPES[workflow];
    if (!recipe) throw new BadRequestException(GENERATIONS_MESSAGES.rerunNoPrompt);

    const source = await this.jobs.findById(rerun.jobId);
    if (!source)
      throw new ErrorWithDetails({
        status: HttpStatus.BAD_REQUEST,
        message: GENERATIONS_MESSAGES.rerunSourceJobGone,
        details: GENERATIONS_MESSAGES.rerunSourceJobGoneDetails,
      });

    const items = rerun.tasks.map(({ itemIndex, taskIndex }) => {
      const item = source.items[itemIndex];
      if (!item) throw new BadRequestException(GENERATIONS_MESSAGES.rerunItemNotFound);
      if (item.sources.length === 0 || !item.resultName)
        throw new ErrorWithDetails({
          status: HttpStatus.BAD_REQUEST,
          message: GENERATIONS_MESSAGES.rerunNoSources,
          details: GENERATIONS_MESSAGES.rerunNoSourcesDetails,
        });

      return { item, resultName: item.resultName, taskIndex };
    });

    const resultsSet = await this.inputs.requireResultsSet(source.resultsSet.id);
    // занятые имена копятся: две задачи перезапуска не получат одно имя
    const takenNames = new Set(await this.getRunFileNames.execute(source.id));
    const tasks = await Promise.all(
      items.map(async ({ item, resultName: previousName, taskIndex }) => {
        const resultName = toRerunResultName(previousName, [...takenNames]);
        takenNames.add(resultName);

        const inputs = await Promise.all(item.sources.map((s) => this.inputOf(s, images)));
        return {
          item,
          sources: inputs.map(({ source }) => source),
          resultName,
          recipe: recipe(taskIndex),
          images: inputs.map(({ image }) => image),
        };
      }),
    );

    return {
      resultsSet,
      resultsRun: {
        id: source.id,
        name: source.name,
        ownerId: source.ownerId,
        ownerLogin: source.ownerLogin,
        startedAt: source.startedAt ?? source.createdAt,
      },
      // вход — тот же, что у исходных задач; промпт — общий, он во входе перезапуска
      items: tasks.map(({ item, sources, resultName }) => ({
        label: item.label,
        prompt: null,
        sources,
        resultName,
      })),
      run: (context) =>
        this.cloud.runAll(
          tasks.map(({ images: taskImages, recipe: { build, saveNodeId }, resultName }, index) => ({
            index,
            images: taskImages,
            build: (imageNames: string[]) => build(imageNames, prompt, model),
            saveNodeId,
            resultName,
          })),
          context,
        ),
    };
  }

  /** Фото — из набора, если оно ещё там; изображение формы — тот же файл исходной генерации. */
  private async inputOf(
    source: GenerationSourceType,
    images: Omit<RerunInputType, 'rerun' | 'prompt'>,
  ): Promise<{ source: GenerationSourceType; image: CloudImageSourceType }> {
    if (source.kind === 'photo') {
      const photo = await this.inputs.requireSourcePhoto(source);
      return {
        source: { ...source, sourceFolder: source.sourceFolder ?? photo.sourceFolder },
        image: this.cloud.photo(photo),
      };
    }

    const image = images[source.field];
    if (!image) throw new BadRequestException(GENERATIONS_MESSAGES.rerunInputGone);

    return {
      source: { ...source, sourceFolder: source.sourceFolder ?? image.sourceFolder },
      image: this.cloud.storedImage(image),
    };
  }
}
