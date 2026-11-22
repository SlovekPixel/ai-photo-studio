import {
  cloneWorkflow,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import type {
  ImagePairType,
  PairWorkflowType,
} from '~/modules/generations/domain/workflows/pair-workflow.type';
import template from '~/modules/generations/domain/workflows/templates/gpt-2imgbatch2img-cloud.json';

// Python-версия: workflows/gpt_2imgbatch2img_cloud.py, шаблон api_json/gpt_2imgbatch2img_api_cloud.json
const TEMPLATE: ComfyWorkflowType = template;

const GPT_NODE = '6';
const FIRST_IMAGE_NODE = '9';
const SECOND_IMAGE_NODE = '10';

/** Узел, файл которого скачивается как результат. */
export const GPT_SAVE_NODE = '11';

/** Одна GPT-генерация по паре изображений. */
export const buildGptPairWorkflow = (pair: ImagePairType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);

  setNodeInput(workflow, FIRST_IMAGE_NODE, 'image', pair.firstImageName);
  setNodeInput(workflow, SECOND_IMAGE_NODE, 'image', pair.secondImageName);
  setNodeInput(workflow, GPT_NODE, 'prompt', pair.prompt);
  setNodeInput(workflow, GPT_NODE, 'seed', pair.seed);

  return workflow;
};

export const GPT_PAIR_WORKFLOW: PairWorkflowType = {
  build: buildGptPairWorkflow,
  saveNodeId: GPT_SAVE_NODE,
};
