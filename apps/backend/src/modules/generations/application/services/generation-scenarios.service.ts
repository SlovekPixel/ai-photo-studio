import { Injectable } from '@nestjs/common';
import type { GenerationWorkflowType } from 'types/generations';
import type {
  GenerationPlanOptionsType,
  GenerationPlanType,
  IGenerationScenario,
} from '~/modules/generations/application/scenarios/generation-scenario.type';
import { NbpCoversScenario } from '~/modules/generations/application/scenarios/nbp-covers.scenario';
import { NbpFunnelAdaptiveScenario } from '~/modules/generations/application/scenarios/nbp-funnel-adaptive.scenario';
import { NbpFunnelScenario } from '~/modules/generations/application/scenarios/nbp-funnel.scenario';
import {
  GptCoversScenario,
  SeedreamCoversScenario,
} from '~/modules/generations/application/scenarios/pair-covers.scenario';
import {
  GptFunnelAdaptiveScenario,
  SeedreamFunnelAdaptiveScenario,
} from '~/modules/generations/application/scenarios/pair-funnel-adaptive.scenario';
import { TaskRerunScenario } from '~/modules/generations/application/scenarios/task-rerun.scenario';
import { UpscaleScenario } from '~/modules/generations/application/scenarios/upscale.scenario';
import { isRerunInput } from '~/modules/generations/domain/rules/stored-input.rule';
import type {
  StoredGenerationInputType,
  StoredInputsType,
} from '~/modules/generations/domain/types/generation-input.type';

type ScenariosType = {
  [W in GenerationWorkflowType]: IGenerationScenario<StoredInputsType[W]>;
};

/**
 * Сценарии по имени: план строится при постановке в очередь и ещё раз — при выполнении.
 * Перезапуск задачи — тот же сценарий, но одна задача по истории исходной генерации.
 */
@Injectable()
export class GenerationScenariosService {
  private readonly scenarios: ScenariosType;

  constructor(
    nbpCovers: NbpCoversScenario,
    nbpFunnelAdaptive: NbpFunnelAdaptiveScenario,
    nbpFunnel: NbpFunnelScenario,
    gptCovers: GptCoversScenario,
    gptFunnelAdaptive: GptFunnelAdaptiveScenario,
    seedreamCovers: SeedreamCoversScenario,
    seedreamFunnelAdaptive: SeedreamFunnelAdaptiveScenario,
    upscale: UpscaleScenario,
    private readonly rerun: TaskRerunScenario,
  ) {
    this.scenarios = {
      'nbp-covers': nbpCovers,
      'nbp-funnel-adaptive': nbpFunnelAdaptive,
      'nbp-funnel': nbpFunnel,
      'gpt-covers': gptCovers,
      'gpt-funnel-adaptive': gptFunnelAdaptive,
      'seedream-covers': seedreamCovers,
      'seedream-funnel-adaptive': seedreamFunnelAdaptive,
      'seedvr2-upscale': upscale,
    };
  }

  prepare(
    workflow: GenerationWorkflowType,
    input: StoredGenerationInputType,
    options?: GenerationPlanOptionsType,
  ): Promise<GenerationPlanType> {
    if (isRerunInput(input)) return this.rerun.prepare(workflow, input);

    // вход и сценарий записаны в генерацию вместе — форма входа соответствует сценарию
    const scenario = this.scenarios[workflow] as IGenerationScenario<StoredGenerationInputType>;

    return scenario.prepare(input, options);
  }
}
