/** Сценарии генерации — вкладки Python-версии (web/main.py) один к одному. */
export const GENERATION_WORKFLOWS = [
  'nbp-covers',
  'nbp-funnel-adaptive',
  'nbp-funnel',
  'gpt-covers',
  'gpt-funnel-adaptive',
  'seedvr2-upscale',
] as const;

export type GenerationWorkflowName = (typeof GENERATION_WORKFLOWS)[number];

export const GENERATION_WORKFLOW_TITLES: Record<GenerationWorkflowName, string> = {
  'nbp-covers': 'Обложки (NBP)',
  'nbp-funnel-adaptive': 'Адаптив воронки (NBP)',
  'nbp-funnel': 'Воронка (NBP)',
  'gpt-covers': 'Обложки (GPT)',
  'gpt-funnel-adaptive': 'Адаптив воронки (GPT)',
  'seedvr2-upscale': 'Апскейл (SeedVR2)',
};

/** Изображения из формы запуска — под этими полями они лежат во входе генерации и хранятся вместе с ней. */
export const GENERATION_INPUT_FIELDS = ['baseImage', 'firstImage', 'secondImage'] as const;

export type GenerationInputFieldName = (typeof GENERATION_INPUT_FIELDS)[number];

export const GENERATION_INPUT_TITLES: Record<GenerationInputFieldName, string> = {
  baseImage: 'Базовое изображение',
  firstImage: 'Изображение 1',
  secondImage: 'Изображение 2',
};

/** Сколько задач одной генерации одновременно летит в Comfy Cloud — у всех сценариев одинаково. */
export const GENERATION_CONCURRENCY = 5;

export const UPSCALE_DEFAULT_WIDTH = 3000;
export const UPSCALE_WIDTH_STEP = 100;
export const UPSCALE_MAX_WIDTH = 16_000;

/** Результаты генерации — в наборе галереи: upload/<набор>/results/<папка генерации>/… */
export const GENERATION_RESULTS_FOLDER = 'results';

export const PROMPT_MAX_LENGTH = 20_000;

/** Несколько промптов в одном поле разделяются пустой строкой. */
export const PROMPTS_SEPARATOR = /\n\s*\n+/;

export const IMAGE_MAX_SIZE_MB = 20;
export const IMAGE_MAX_SIZE_BYTES = IMAGE_MAX_SIZE_MB * 1024 * 1024;
