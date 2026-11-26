import type { GenerationModelVersion } from 'constants/generations';
import {
  cloneWorkflow,
  keepOnlyBranch,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import { applyNanoBananaModel } from './nano-banana-model';
import template from '~/modules/generations/domain/workflows/templates/nbp-batchbatch2img-4x-cloud.json';

// Python-версия: workflows/nbp_batchbatch2img_4x_api.py, шаблон api_json/nbp_batchbatch2img_4x_api.json.
// Для Cloud: Load Image Batch (читал папки сам) → LoadImage, SaveImageKJ (писал в папку) → SaveImage.
const TEMPLATE: ComfyWorkflowType = template;

const BRANCHES = [
  { loader: '22', batch: '82', gemini: '83', save: '24' },
  { loader: '27', batch: '84', gemini: '85', save: '28' },
  { loader: '30', batch: '86', gemini: '87', save: '31' },
  { loader: '33', batch: '88', gemini: '89', save: '34' },
];

const FIRST_IMAGE_NODE = '80';
const PROMPT_NODE = '47';

/** Узел, файл которого скачивается как результат задачи с этой веткой. */
export const nbpFunnelAdaptiveSaveNode = (branch: number): string => BRANCHES[branch]!.save;

interface NbpFunnelAdaptiveTaskType {
  /** Имена загруженных в Comfy Cloud изображений: из папки 1 и из папки 2. */
  firstImageName: string;
  secondImageName: string;
  prompt: string;
  /** Ветка — по номеру изображения во второй папке, как позиция в пакете Python-версии. */
  branch: number;
  /** Seed узла Gemini. */
  seed: number;
  model?: GenerationModelVersion;
}

/** Адаптив воронки: изображение папки 1 + изображение папки 2. */
export const buildNbpFunnelAdaptiveWorkflow = (
  task: NbpFunnelAdaptiveTaskType,
): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);
  const { loader, gemini } = keepOnlyBranch(workflow, BRANCHES, task.branch);

  setNodeInput(workflow, FIRST_IMAGE_NODE, 'image', task.firstImageName);
  setNodeInput(workflow, loader, 'image', task.secondImageName);
  setNodeInput(workflow, PROMPT_NODE, 'value', task.prompt);
  setNodeInput(workflow, gemini, 'seed', task.seed);
  applyNanoBananaModel(workflow[gemini]!, task.model);

  return workflow;
};
