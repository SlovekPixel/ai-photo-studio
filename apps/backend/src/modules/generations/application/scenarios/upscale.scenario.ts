import { Injectable } from '@nestjs/common';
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
import { toPhotoSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toUniqueResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildUpscaleWorkflow,
  UPSCALE_SAVE_NODE,
} from '~/modules/generations/domain/workflows/seedvr2-upscale.workflow';

/**
 * «Апскейл изображений (Cloud) SeedVR2»: каждое фото набора до минимальной ширины.
 * Результаты — в results/<папка генерации>/ набора под именами исходников.
 */
@Injectable()
export class UpscaleScenario implements IGenerationScenario<StoredInputsType['seedvr2-upscale']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  async prepare(
    { setId, photoIds, sourcePhotoIds, width }: StoredInputsType['seedvr2-upscale'],
    options?: GenerationPlanOptionsType,
  ): Promise<GenerationPlanType> {
    const set = await this.inputs.requirePhotoSet(
      setId,
      PHOTO_SET_MESSAGES,
      photoIds,
      sourcePhotoIds,
      options,
    );
    const resultNames = toUniqueResultNames(set.photos.map(({ name }) => name));

    const tasks: CloudTaskType[] = set.photos.map((photo, index) => ({
      index,
      images: [this.cloud.photo(photo)],
      build: ([imageName]) => buildUpscaleWorkflow({ imageName: imageName!, width }),
      saveNodeId: UPSCALE_SAVE_NODE,
      resultName: resultNames[index]!,
    }));

    return {
      resultsSet: { id: set.id, name: set.name },
      items: set.photos.map((photo, index) => ({
        label: photo.name,
        prompt: null,
        sources: [toPhotoSource(photo)],
        resultName: resultNames[index]!,
      })),
      run: (context) => this.cloud.runAll(tasks, context),
    };
  }
}
