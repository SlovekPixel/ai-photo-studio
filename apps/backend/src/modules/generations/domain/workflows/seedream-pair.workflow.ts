import { getGenerationModel } from 'constants/generations';
import {
  cloneWorkflow,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import type {
  ImagePairType,
  PairWorkflowType,
} from '~/modules/generations/domain/workflows/pair-workflow.type';
import template from '~/modules/generations/domain/workflows/templates/seedream-2img2img-cloud.json';

// Шаблон — seedream5.5.json из Comfy Cloud: Seedream 5.5, пресет 2K 1776×2368 (3:4), без водяного знака,
// результат — PNG. Меняются только промпт, изображения и seed
const TEMPLATE: ComfyWorkflowType = template;

const SEEDREAM_NODE = '1';
const FIRST_IMAGE_NODE = '5';
const SECOND_IMAGE_NODE = '6';

/** Узел, файл которого скачивается как результат. */
export const SEEDREAM_SAVE_NODE = '4';

/** Одна генерация Seedream по паре изображений: image_1 — первое, image_2 — второе. */
export const buildSeedreamPairWorkflow = (pair: ImagePairType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);

  setNodeInput(workflow, FIRST_IMAGE_NODE, 'image', pair.firstImageName);
  setNodeInput(workflow, SECOND_IMAGE_NODE, 'image', pair.secondImageName);
  setNodeInput(workflow, SEEDREAM_NODE, 'prompt', pair.prompt);
  setNodeInput(workflow, SEEDREAM_NODE, 'model.seed', pair.seed);

  const model = getGenerationModel('seedream-covers', pair.model);
  const { inputs } = workflow[SEEDREAM_NODE]!;
  inputs.model = model.nodeModel;
  inputs['model.size_preset'] = model.nodeSizePreset;
  if (model.nodeModel !== 'seedream 5.5') delete inputs['model.background'];
  if (model.nodeModel === 'seedream 5.0 pro' || model.nodeModel === 'seedream 5.0 lite') {
    inputs['model.thinking'] = true;
  }
  if (model.nodeModel === 'seedream 5.0 lite') {
    inputs['model.max_images'] = 1;
    inputs['model.fail_on_partial'] = false;
  }

  return workflow;
};

export const SEEDREAM_PAIR_WORKFLOW: PairWorkflowType = {
  build: buildSeedreamPairWorkflow,
  saveNodeId: SEEDREAM_SAVE_NODE,
};
