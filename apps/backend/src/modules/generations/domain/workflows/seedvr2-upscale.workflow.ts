import {
  cloneWorkflow,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import template from '~/modules/generations/domain/workflows/templates/seedvr2-upscaler-fast-cloud.json';

// Python-версия: workflows/seedvr2_batch_upscale_cloud.py, шаблон api_json/seedvr2-upscaler-fast-api-cloud.json
const TEMPLATE: ComfyWorkflowType = template;

const LOAD_IMAGE_NODE = '80';
const WIDTH_NODE = '83';

/** Узел, файл которого скачивается как результат. */
export const UPSCALE_SAVE_NODE = '91';

/** Апскейл одного изображения до минимальной ширины width. */
export const buildUpscaleWorkflow = ({
  imageName,
  width,
}: {
  imageName: string;
  width: number;
}): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);

  setNodeInput(workflow, LOAD_IMAGE_NODE, 'image', imageName);
  setNodeInput(workflow, WIDTH_NODE, 'value', width);

  return workflow;
};
