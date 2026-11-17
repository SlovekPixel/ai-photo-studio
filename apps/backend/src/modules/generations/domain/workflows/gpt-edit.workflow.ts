import {
  cloneWorkflow,
  removeNodes,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import template from '~/modules/generations/domain/workflows/templates/gpt-2imgbatch2img-cloud.json';

// Шаблон пары изображений без второго: правка — «изображение + промпт → изображение»
const TEMPLATE: ComfyWorkflowType = template;

const GPT_NODE = '6';
const IMAGE_NODE = '9';
const SECOND_IMAGE_NODE = '10';
const SECOND_IMAGE_INPUT = 'model.images.image_2';

/** Узел, файл которого скачивается как правленый результат. */
export const GPT_EDIT_SAVE_NODE = '11';

interface GptEditTaskType {
  /** Имя загруженного в Comfy Cloud результата, который правится. */
  imageName: string;
  prompt: string;
}

/**
 * Точечная правка одного изображения. Размер результата шаблон берёт у входа (GetImageSize),
 * поэтому правка совпадает с исходным по размеру.
 */
export const buildGptEditWorkflow = (task: GptEditTaskType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);

  removeNodes(workflow, [SECOND_IMAGE_NODE]);
  delete workflow[GPT_NODE]!.inputs[SECOND_IMAGE_INPUT];

  setNodeInput(workflow, IMAGE_NODE, 'image', task.imageName);
  setNodeInput(workflow, GPT_NODE, 'prompt', task.prompt);

  return workflow;
};
