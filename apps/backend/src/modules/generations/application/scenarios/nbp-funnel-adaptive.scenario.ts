import { Injectable } from '@nestjs/common';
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
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import { toPhotoSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toNumberedResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildNbpFunnelAdaptiveWorkflow,
  nbpFunnelAdaptiveSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel-adaptive.workflow';

/**
 * «Генерация адаптива воронки (NBP)»: каждое фото набора 1 со всеми фото набора 2.
 * Результаты — в results/<папка генерации>/ набора 2, в подпапках по именам фото набора 1,
 * как <имя фото набора 2>_00001_.png — раскладка Python-версии.
 */
@Injectable()
export class NbpFunnelAdaptiveScenario implements IGenerationScenario<
  StoredInputsType['nbp-funnel-adaptive']
> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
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
    }: StoredInputsType['nbp-funnel-adaptive'],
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

    // порядок задач — как в Python-версии: фото набора 1, затем все фото набора 2
    const pairs = first.photos.flatMap((firstPhoto) =>
      second.photos.map((secondPhoto, secondIndex) => ({ firstPhoto, secondPhoto, secondIndex })),
    );
    const resultNames = toNumberedResultNames(
      pairs.map(({ firstPhoto, secondPhoto }) => `${firstPhoto.stem}/${secondPhoto.stem}`),
    );

    const tasks: CloudTaskType[] = pairs.map(({ firstPhoto, secondPhoto, secondIndex }, index) => {
      const branch = nbpBranchOf(secondIndex);

      return {
        index,
        images: [this.cloud.photo(firstPhoto), this.cloud.photo(secondPhoto)],
        build: ([firstImageName, secondImageName]) =>
          buildNbpFunnelAdaptiveWorkflow({
            firstImageName: firstImageName!,
            secondImageName: secondImageName!,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpFunnelAdaptiveSaveNode(branch),
        resultName: resultNames[index]!,
      };
    });

    return {
      resultsSet: { id: second.id, name: second.name },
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
