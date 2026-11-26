import type { GenerationModelVersion } from 'constants/generations';
import {
  cloneWorkflow,
  keepOnlyBranch,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import { applyNanoBananaModel } from './nano-banana-model';
import template from '~/modules/generations/domain/workflows/templates/nbp-imgbatch2img-4x-cloud.json';

// Python-версия: workflows/nbp_imgbatch2img_4x_api.py, шаблон api_json/nbp_imgbatch2img_4x_api.json.
// Для Cloud: Load Image Batch (читал папку сам) → LoadImage, SaveImageKJ (писал в папку) → SaveImage.
const TEMPLATE: ComfyWorkflowType = template;

const BRANCHES = [
  { loader: '22', batch: '86', gemini: '87', save: '24' },
  { loader: '27', batch: '84', gemini: '85', save: '28' },
  { loader: '30', batch: '82', gemini: '83', save: '31' },
  { loader: '33', batch: '80', gemini: '81', save: '34' },
];

const PROMPT_NODE = '47';
const BASE_IMAGE_NODE = '51';

/** Узел, файл которого скачивается как результат задачи с этой веткой. */
export const nbpCoversSaveNode = (branch: number): string => BRANCHES[branch]!.save;

interface NbpCoversTaskType {
  /** Имена загруженных в Comfy Cloud изображений. */
  baseImageName: string;
  photoImageName: string;
  prompt: string;
  branch: number;
  /** Seed узла Gemini. */
  seed: number;
  model?: GenerationModelVersion;
}

/** Обложка: базовое изображение + одна фотография папки. */
export const buildNbpCoversWorkflow = (task: NbpCoversTaskType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);
  const { loader, gemini } = keepOnlyBranch(workflow, BRANCHES, task.branch);

  setNodeInput(workflow, BASE_IMAGE_NODE, 'image', task.baseImageName);
  setNodeInput(workflow, loader, 'image', task.photoImageName);
  setNodeInput(workflow, PROMPT_NODE, 'value', task.prompt);
  setNodeInput(workflow, gemini, 'seed', task.seed);
  applyNanoBananaModel(workflow[gemini]!, task.model);

  return workflow;
};
