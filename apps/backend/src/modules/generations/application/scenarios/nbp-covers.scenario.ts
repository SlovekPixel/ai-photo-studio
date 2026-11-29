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
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import { toInputSource, toPhotoSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toNumberedResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildNbpCoversWorkflow,
  nbpCoversSaveNode,
} from '~/modules/generations/domain/workflows/nbp-covers.workflow';

/**
 * «Генерация обложек (NBP)»: базовое изображение с каждым фото набора.
 * Результаты — в results/<папка генерации>/ набора как <имя фото>_00001_.png.
 */
@Injectable()
export class NbpCoversScenario implements IGenerationScenario<StoredInputsType['nbp-covers']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  async prepare(
    { model, setId, photoIds, sourcePhotoIds, prompt, baseImage }: StoredInputsType['nbp-covers'],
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
    const resultNames = toNumberedResultNames(set.photos.map(({ stem }) => stem));

    const tasks: CloudTaskType[] = set.photos.map((photo, index) => {
      const branch = nbpBranchOf(index);

      return {
        index,
        images: [baseSource, this.cloud.photo(photo)],
        build: ([baseImageName, photoImageName]) =>
          buildNbpCoversWorkflow({
            baseImageName: baseImageName!,
            photoImageName: photoImageName!,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpCoversSaveNode(branch),
        resultName: resultNames[index]!,
      };
    });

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
