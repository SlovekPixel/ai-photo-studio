import { Injectable } from '@nestjs/common';
import type { CoversWorkflowName } from 'constants/generations';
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
  GenerationInputsService,
  PHOTO_SET_MESSAGES,
} from '~/modules/generations/application/services/generation-inputs.service';
import { toInputSource, toPhotoSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toUniqueResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import { GPT_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/gpt-pair.workflow';
import type { PairWorkflowType } from '~/modules/generations/domain/workflows/pair-workflow.type';
import { SEEDREAM_PAIR_WORKFLOW } from '~/modules/generations/domain/workflows/seedream-pair.workflow';

type PairCoversWorkflowName = Exclude<CoversWorkflowName, 'nbp-covers'>;

/**
 * Обложки моделью «пара изображений → одно»: базовое изображение (image_1) с каждым фото набора (image_2).
 * Результаты — в results/<папка генерации>/ набора под именами исходников.
 */
abstract class PairCoversScenario implements IGenerationScenario<
  StoredInputsType[PairCoversWorkflowName]
> {
  protected constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
    private readonly pair: PairWorkflowType,
  ) {}

  async prepare(
    {
      model,
      setId,
      photoIds,
      sourcePhotoIds,
      prompt,
      baseImage,
    }: StoredInputsType[PairCoversWorkflowName],
    options?: GenerationPlanOptionsType,
  ): Promise<GenerationPlanType> {
    const set = await this.inputs.requirePhotoSet(
      setId,
      PHOTO_SET_MESSAGES,
      photoIds,
      sourcePhotoIds,
      options,
    );
    const baseSource = this.cloud.storedImage(baseImage);
    const resultNames = toUniqueResultNames(set.photos.map(({ name }) => name));

    const tasks: CloudTaskType[] = set.photos.map((photo, index) => ({
      index,
      images: [baseSource, this.cloud.photo(photo)],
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
      resultsSet: { id: set.id, name: set.name },
      items: set.photos.map((photo, index) => ({
        label: photo.name,
        prompt: null,
        sources: [toInputSource('baseImage'), toPhotoSource(photo)],
        resultName: resultNames[index]!,
      })),
      run: (context) => this.cloud.runAll(tasks, context),
    };
  }
}

/** «Генерация обложек (GPT) Cloud» Python-версии. */
@Injectable()
export class GptCoversScenario extends PairCoversScenario {
  constructor(inputs: GenerationInputsService, cloud: CloudTaskService) {
    super(inputs, cloud, GPT_PAIR_WORKFLOW);
  }
}

/** Обложки (Seedream): то же, что у GPT, — моделью Seedream 5.5. */
@Injectable()
export class SeedreamCoversScenario extends PairCoversScenario {
  constructor(inputs: GenerationInputsService, cloud: CloudTaskService) {
    super(inputs, cloud, SEEDREAM_PAIR_WORKFLOW);
  }
}
