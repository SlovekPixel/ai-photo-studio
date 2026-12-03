import { BadRequestException, Injectable } from '@nestjs/common';
import { CREATIVE_FUNNEL_RESULTS_SET_ID } from 'constants/gallery';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import type {
  GenerationPlanType,
  IGenerationScenario,
} from '~/modules/generations/application/scenarios/generation-scenario.type';
import {
  type CloudImageSourceType,
  type CloudTaskType,
  CloudTaskService,
} from '~/modules/generations/application/services/cloud-task.service';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { splitPrompts, toPromptLabel } from '~/modules/generations/domain/rules/batching.rule';
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import { toInputSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toNumberedResultNames } from '~/modules/generations/domain/rules/result-names.rule';
import { randomGenerationSeed } from '~/modules/generations/domain/rules/seed.rule';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildNbpFunnelWorkflow,
  NBP_FUNNEL_FILE_PREFIX,
  nbpFunnelSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel.workflow';

/**
 * «Генерация воронки (NBP)»: одно-два изображения и несколько промптов — по картинке на промпт.
 * Результаты — в хранилище креативной воронки под именами funnel_00001_.png, funnel_00002_.png…
 */
@Injectable()
export class NbpFunnelScenario implements IGenerationScenario<StoredInputsType['nbp-funnel']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  async prepare({
    model,
    prompts: promptsText,
    setId,
    firstImage,
    secondImage,
  }: StoredInputsType['nbp-funnel']): Promise<GenerationPlanType> {
    const prompts = splitPrompts(promptsText);
    if (prompts.length === 0) throw new BadRequestException(GENERATIONS_MESSAGES.promptsNotFound);

    const resultsSet = await this.inputs.requireResultsSet(setId ?? CREATIVE_FUNNEL_RESULTS_SET_ID);
    const sources: CloudImageSourceType[] = [
      this.cloud.storedImage(firstImage),
      ...(secondImage ? [this.cloud.storedImage(secondImage)] : []),
    ];
    const resultNames = toNumberedResultNames(prompts.map(() => NBP_FUNNEL_FILE_PREFIX));
    const itemSources = [
      toInputSource('firstImage', firstImage.sourceFolder),
      ...(secondImage ? [toInputSource('secondImage', secondImage.sourceFolder)] : []),
    ];

    const tasks: CloudTaskType[] = prompts.map((prompt, index) => {
      const branch = nbpBranchOf(index);

      return {
        index,
        images: sources,
        build: ([firstImageName, secondImageName]) =>
          buildNbpFunnelWorkflow({
            firstImageName: firstImageName!,
            secondImageName: secondImageName ?? null,
            prompt,
            branch,
            seed: randomGenerationSeed(),
            model,
          }),
        saveNodeId: nbpFunnelSaveNode(branch),
        resultName: resultNames[index]!,
      };
    });

    return {
      resultsSet,
      items: prompts.map((prompt, index) => ({
        label: toPromptLabel(prompt),
        prompt,
        sources: itemSources,
        resultName: resultNames[index]!,
      })),
      run: (context) => this.cloud.runAll(tasks, context),
    };
  }
}
