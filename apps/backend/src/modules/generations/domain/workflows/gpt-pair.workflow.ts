import {
  cloneWorkflow,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import template from '~/modules/generations/domain/workflows/templates/gpt-2imgbatch2img-cloud.json';

// Python-версия: workflows/gpt_2imgbatch2img_cloud.py, шаблон api_json/gpt_2imgbatch2img_api_cloud.json
const TEMPLATE: ComfyWorkflowType = template;

const GPT_NODE = '6';
const FIRST_IMAGE_NODE = '9';
const SECOND_IMAGE_NODE = '10';

/** Узел, файл которого скачивается как результат. */
export const GPT_SAVE_NODE = '11';

interface GptPairType {
  /** Имена загруженных в Comfy Cloud изображений. */
  firstImageName: string;
  secondImageName: string;
  prompt: string;
}

/** Одна GPT-генерация по паре изображений. */
export const buildGptPairWorkflow = (pair: GptPairType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);

  setNodeInput(workflow, FIRST_IMAGE_NODE, 'image', pair.firstImageName);
  setNodeInput(workflow, SECOND_IMAGE_NODE, 'image', pair.secondImageName);
  setNodeInput(workflow, GPT_NODE, 'prompt', pair.prompt);

  return workflow;
};
