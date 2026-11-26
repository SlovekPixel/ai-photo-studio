import type { GenerationModelVersion } from 'constants/generations';
import {
  cloneWorkflow,
  keepOnlyBranch,
  removeNodes,
  setNodeInput,
} from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import { applyNanoBananaModel } from './nano-banana-model';
import template from '~/modules/generations/domain/workflows/templates/nbp-imgprompts2img-4x-cloud.json';

// Python-версия: workflows/nbp_imgprompts2img_4x_api.py, шаблон api_json/nbp_imgprompts2img_4x_api.json.
// Для Cloud: SaveImageKJ (писал в папку) → SaveImage, узел с путём убран.
const TEMPLATE: ComfyWorkflowType = template;

const BRANCHES = [
  { gemini: '787', save: '790' },
  { gemini: '792', save: '791' },
  { gemini: '796', save: '795' },
  { gemini: '794', save: '793' },
];

const FIRST_IMAGE_NODE = '766';
const SECOND_IMAGE_NODE = '768';
const BATCH_IMAGES_NODE = '782';

/** Префикс файлов результата: SaveImageKJ в шаблоне сохранял funnel_00001_.png, funnel_00002_.png… */
export const NBP_FUNNEL_FILE_PREFIX = 'funnel';

/** Узел, файл которого скачивается как результат задачи с этой веткой. */
export const nbpFunnelSaveNode = (branch: number): string => BRANCHES[branch]!.save;

interface NbpFunnelTaskType {
  /** Имена загруженных в Comfy Cloud изображений; второго может не быть. */
  firstImageName: string;
  secondImageName: string | null;
  prompt: string;
  /** Ветка — по номеру промпта, как позиция в пакете Python-версии. */
  branch: number;
  /** Seed узла Gemini. */
  seed: number;
  model?: GenerationModelVersion;
}

/** Воронка: одно-два изображения и один промпт. */
export const buildNbpFunnelWorkflow = (task: NbpFunnelTaskType): ComfyWorkflowType => {
  const workflow = cloneWorkflow(TEMPLATE);
  const { gemini } = keepOnlyBranch(workflow, BRANCHES, task.branch);

  setNodeInput(workflow, FIRST_IMAGE_NODE, 'image', task.firstImageName);

  if (task.secondImageName) {
    setNodeInput(workflow, SECOND_IMAGE_NODE, 'image', task.secondImageName);
  } else {
    // без второго изображения склейка не нужна: генерация берёт первое напрямую
    removeNodes(workflow, [SECOND_IMAGE_NODE, BATCH_IMAGES_NODE]);
    setNodeInput(workflow, gemini, 'images', [FIRST_IMAGE_NODE, 0]);
  }

  setNodeInput(workflow, gemini, 'prompt', task.prompt);
  setNodeInput(workflow, gemini, 'seed', task.seed);
  applyNanoBananaModel(workflow[gemini]!, task.model);

  return workflow;
};
