import { Injectable } from '@nestjs/common';
import type { FunnelAdaptiveWorkflowName } from 'constants/generations';
import { MAX_GENERATION_ITEMS } from '~/modules/generations/application/constants/generation-limits';
import { createTooManyItemsError } from '~/modules/generations/application/errors/generations-errors';
import type {
  GenerationPlanOptionsType,
  GenerationPlanType,
  IGenerationScenario,
} from '~/modules/generations/application/scenarios/generation-scenario.type';
import {
  type CloudTaskType,
  CloudTaskService,
} from '~/modules/generations/application/services/cloud-task.service';
import {
  FIRST_SET_MESSAGES,
  GenerationInputsService,
  SECOND_SET_MESSAGES,
} from '~/modules/generations/application/services/generation-inputs.service';
import { toPhotoSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toUniqueResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import { GPT_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/gpt-pair.workflow';
import type { PairWorkflowType } from '~/modules/generations/domain/workflows/pair-workflow.type';
import { SEEDREAM_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/seedream-pair.workflow';

type PairFunnelAdaptiveWorkflowName = Exclude<FunnelAdaptiveWorkflowName, 'nbp-funnel-adaptive'>;

/**
 * Адаптив воронки моделью «пара изображений → одно»: каждое фото набора 1 (image_1) с каждым фото
 * набора 2 (image_2). Результаты — в results/<папка генерации>/ набора 1, в подпапках по именам его фото —
 * раскладка Python-версии.
 */
abstract class PairFunnelAdaptiveScenario implements IGenerationScenario<
  StoredInputsType[PairFunnelAdaptiveWorkflowName]
> {
  protected constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
    private readonly pair: PairWorkflowType,
  ) {}

  async prepare(
    {
      model,
      firstSetId,
      firstPhotoIds,
      firstSourcePhotoIds,
      secondSetId,
      secondPhotoIds,
      secondSourcePhotoIds,
      prompt,
    }: StoredInputsType[PairFunnelAdaptiveWorkflowName],
    options?: GenerationPlanOptionsType,
  ): Promise<GenerationPlanType> {
    const [first, second] = await Promise.all([
      this.inputs.requirePhotoSet(
        firstSetId,
        FIRST_SET_MESSAGES,
        firstPhotoIds,
        firstSourcePhotoIds,
        options,
      ),
      this.inputs.requirePhotoSet(
        secondSetId,
        SECOND_SET_MESSAGES,
        secondPhotoIds,
        secondSourcePhotoIds,
        options,
      ),
    ]);
    const itemsCount = first.photos.length * second.photos.length;
    if (itemsCount > MAX_GENERATION_ITEMS) throw createTooManyItemsError(itemsCount);

    const pairs = first.photos.flatMap((firstPhoto) =>
      second.photos.map((secondPhoto) => ({ firstPhoto, secondPhoto })),
    );
    const resultNames = toUniqueResultNames(
      pairs.map(({ firstPhoto, secondPhoto }) => `${firstPhoto.stem}/${secondPhoto.name}`),
    );

    const tasks: CloudTaskType[] = pairs.map(({ firstPhoto, secondPhoto }, index) => ({
      index,
      images: [this.cloud.photo(firstPhoto), this.cloud.photo(secondPhoto)],
      build: ([firstImageName, secondImageName]) =>
        this.pair.build({
          firstImageName: firstImageName!,
          secondImageName: secondImageName!,
          prompt,
          seed: randomGenerationSeed(),
          model,
        }),
      saveNodeId: this.pair.saveNodeId,
      resultName: resultNames[index]!,
    }));

    return {
      resultsSet: { id: first.id, name: first.name },
      items: pairs.map(({ firstPhoto, secondPhoto }, index) => ({
        label: `${firstPhoto.name} + ${secondPhoto.name}`,
        prompt: null,
        sources: [toPhotoSource(firstPhoto), toPhotoSource(secondPhoto)],
        resultName: resultNames[index]!,
      })),
      run: (context) => this.cloud.runAll(tasks, context),
    };
  }
}

/** «Генерация адаптива воронки (GPT) Cloud» Python-версии. */
@Injectable()
export class GptFunnelAdaptiveScenario extends PairFunnelAdaptiveScenario {
  constructor(inputs: GenerationInputsService, cloud: CloudTaskService) {
    super(inputs, cloud, GPT_PAIR_WORKFLOW);
  }
}

/** Адаптив воронки (Seedream): то же, что у GPT, — моделью Seedream 5.5. */
@Injectable()
export class SeedreamFunnelAdaptiveScenario extends PairFunnelAdaptiveScenario {
  constructor(inputs: GenerationInputsService, cloud: CloudTaskService) {
    super(inputs, cloud, SEEDREAM_PAIR_WORKFLOW);
  }
}
