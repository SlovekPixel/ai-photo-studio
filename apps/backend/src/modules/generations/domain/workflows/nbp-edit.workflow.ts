import { setNodeInput } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import {
  buildNbpFunnelWorkflow,
  nbpFunnelSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel.workflow';

// Правка — воронка с одним изображением и одним промптом, по первой ветке шаблона
const BRANCH = 0;
const GEMINI_NODE = '787';

/** Узел, файл которого скачивается как правленый результат. */
export const NBP_EDIT_SAVE_NODE = nbpFunnelSaveNode(BRANCH);

interface NbpEditTaskType {
  /** Имя загруженного в Comfy Cloud результата, который правится. */
  imageName: string;
  prompt: string;
}

/**
 * Точечная правка одного изображения. Соотношение сторон — как у исходного («auto»),
 * а не «3:4» воронки: правленый результат встаёт на место исходного без обрезки.
 */
export const buildNbpEditWorkflow = ({ imageName, prompt }: NbpEditTaskType): ComfyWorkflowType => {
  const workflow = buildNbpFunnelWorkflow({
    firstImageName: imageName,
    secondImageName: null,
    prompt,
    branch: BRANCH,
  });

  setNodeInput(workflow, GEMINI_NODE, 'aspect_ratio', 'auto');

  return workflow;
};
