import { Injectable } from '@nestjs/common';
import type {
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
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildGptPairWorkflow,
  GPT_SAVE_NODE,
} from '~/modules/generations/domain/workflows/gpt-pair.workflow';

/**
 * «Генерация обложек (GPT) Cloud»: базовое изображение с каждым фото набора.
 * Результаты — в results/<папка генерации>/ набора под именами исходников.
 */
@Injectable()
export class GptCoversScenario implements IGenerationScenario<StoredInputsType['gpt-covers']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  async prepare({
    setId,
    photoIds,
    prompt,
    baseImage,
  }: StoredInputsType['gpt-covers']): Promise<GenerationPlanType> {
    const set = await this.inputs.requirePhotoSet(setId, PHOTO_SET_MESSAGES, photoIds);
    const baseSource = this.cloud.storedImage(baseImage);
    const resultNames = toUniqueResultNames(set.photos.map(({ name }) => name));

    const tasks: CloudTaskType[] = set.photos.map((photo, index) => ({
      index,
      images: [baseSource, this.cloud.photo(photo)],
      build: ([firstImageName, secondImageName]) =>
        buildGptPairWorkflow({
          firstImageName: firstImageName!,
          secondImageName: secondImageName!,
          prompt,
        }),
      saveNodeId: GPT_SAVE_NODE,
      resultName: resultNames[index]!,
    }));

    return {
      resultsSet: { id: set.id, name: set.name },
      items: set.photos.map((photo, index) => ({
        label: photo.name,
        prompt: null,
        sources: [toInputSource('baseImage'), toPhotoSource(set, photo)],
        resultName: resultNames[index]!,
      })),
      run: (context) => this.cloud.runAll(tasks, context),
    };
  }
}
