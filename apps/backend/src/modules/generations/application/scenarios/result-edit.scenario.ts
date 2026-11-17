import { Injectable } from '@nestjs/common';
import type {
  GenerationPlanType,
  IGenerationScenario,
} from '~/modules/generations/application/scenarios/generation-scenario.type';
import { CloudTaskService } from '~/modules/generations/application/services/cloud-task.service';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { toResultSource } from '~/modules/generations/domain/rules/item-sources.rule';
import { toEditResultName } from '~/modules/generations/domain/rules/result-names.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import type { StoredInputsType } from '~/modules/generations/domain/types/generation-input.type';
import {
  buildGptEditWorkflow,
  GPT_EDIT_SAVE_NODE,
} from '~/modules/generations/domain/workflows/gpt-edit.workflow';
import {
  buildNbpEditWorkflow,
  NBP_EDIT_SAVE_NODE,
} from '~/modules/generations/domain/workflows/nbp-edit.workflow';

type EditInputType = StoredInputsType['nbp-edit'];

/** Чем правит модель: сборщик workflow и узел с результатом. */
interface EditModelType {
  build: (task: { imageName: string; prompt: string }) => ComfyWorkflowType;
  saveNodeId: string;
}

/**
 * Точечная правка одного результата генерации: результат и промпт → изображение.
 * Правленый файл ложится в папку той же генерации рядом с исходным (<имя>_edit1.png) —
 * его видно в галерее среди её результатов и в её архиве. Исходный результат не меняется.
 */
const prepareResultEdit = async (
  inputs: GenerationInputsService,
  cloud: CloudTaskService,
  { runId, fileId, prompt }: EditInputType,
  model: EditModelType,
): Promise<GenerationPlanType> => {
  const { set, run, file, takenNames } = await inputs.requireResultFile(runId, fileId);
  const resultName = toEditResultName(file.name, takenNames);

  return {
    resultsSet: set,
    resultsRun: run,
    items: [
      {
        label: file.name,
        // промпт общий — он во входе генерации
        prompt: null,
        sources: [toResultSource(set, run.id, file)],
        resultName,
      },
    ],
    run: (context) =>
      cloud.runAll(
        [
          {
            index: 0,
            images: [cloud.photo(file)],
            build: ([imageName]) => model.build({ imageName: imageName!, prompt }),
            saveNodeId: model.saveNodeId,
            resultName,
          },
        ],
        context,
      ),
  };
};

/** «Правка (Nano Banana 2)»: соотношение сторон — как у исходного результата. */
@Injectable()
export class NbpEditScenario implements IGenerationScenario<StoredInputsType['nbp-edit']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  prepare(input: StoredInputsType['nbp-edit']): Promise<GenerationPlanType> {
    return prepareResultEdit(this.inputs, this.cloud, input, {
      build: buildNbpEditWorkflow,
      saveNodeId: NBP_EDIT_SAVE_NODE,
    });
  }
}

/** «Правка (GPT)»: размер — как у исходного результата. */
@Injectable()
export class GptEditScenario implements IGenerationScenario<StoredInputsType['gpt-edit']> {
  constructor(
    private readonly inputs: GenerationInputsService,
    private readonly cloud: CloudTaskService,
  ) {}

  prepare(input: StoredInputsType['gpt-edit']): Promise<GenerationPlanType> {
    return prepareResultEdit(this.inputs, this.cloud, input, {
      build: buildGptEditWorkflow,
      saveNodeId: GPT_EDIT_SAVE_NODE,
    });
  }
}
