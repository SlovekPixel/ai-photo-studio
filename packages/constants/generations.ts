/** Сценарии со своей страницей в бургер-меню — вкладки Python-версии (web/main.py) один к одному. */
export const GENERATION_SCENARIO_WORKFLOWS = [
  'nbp-covers',
  'nbp-funnel-adaptive',
  'nbp-funnel',
  'gpt-covers',
  'gpt-funnel-adaptive',
  'seedvr2-upscale',
] as const;

/**
 * Точечная правка одного результата: запускается из галереи, а правленый файл ложится
 * в папку той же генерации, рядом с исходным. Своей страницы нет.
 */
export const GENERATION_EDIT_WORKFLOWS = ['nbp-edit', 'gpt-edit'] as const;

/** Все сценарии: так генерации записаны в историю и очередь. */
export const GENERATION_WORKFLOWS = [
  ...GENERATION_SCENARIO_WORKFLOWS,
  ...GENERATION_EDIT_WORKFLOWS,
] as const;

export type GenerationWorkflowName = (typeof GENERATION_WORKFLOWS)[number];
export type GenerationScenarioWorkflowName = (typeof GENERATION_SCENARIO_WORKFLOWS)[number];
export type GenerationEditWorkflowName = (typeof GENERATION_EDIT_WORKFLOWS)[number];

export const GENERATION_WORKFLOW_TITLES: Record<GenerationWorkflowName, string> = {
  'nbp-covers': 'Обложки (Nano Banana 2)',
  'nbp-funnel-adaptive': 'Адаптив воронки (Nano Banana 2)',
  'nbp-funnel': 'Воронка (Nano Banana 2)',
  'gpt-covers': 'Обложки (GPT)',
  'gpt-funnel-adaptive': 'Адаптив воронки (GPT)',
  'seedvr2-upscale': 'Апскейл (SeedVR2)',
  'nbp-edit': 'Правка (Nano Banana 2)',
  'gpt-edit': 'Правка (GPT)',
};

/** Чем генерирует сценарий: модель и разрешение результата, если оно у неё настраивается. */
export interface GenerationModelType {
  /** Как модель показывается пользователю. */
  title: string;
  /** Значение model в узле шаблона ComfyUI — по нему тест сверяет, что на странице правда. */
  nodeModel: string;
  /** Разрешение результата — у Nano Banana. */
  resolution?: string;
}

const NANO_BANANA_2: GenerationModelType = {
  title: 'Nano Banana 2 (Gemini 3.1 Flash Image)',
  nodeModel: 'Nano Banana 2 (Gemini 3.1 Flash Image)',
  resolution: '2K',
};

const GPT_IMAGE_2: GenerationModelType = {
  title: 'GPT Image 2',
  nodeModel: 'gpt-image-2',
};

/**
 * Модели сценариев — как в их шаблонах (modules/generations/domain/workflows/templates).
 * Тест workflows.test.ts сверяет их с шаблонами: поменяли шаблон — поменяйте и здесь.
 */
export const GENERATION_WORKFLOW_MODELS: Record<GenerationWorkflowName, GenerationModelType> = {
  'nbp-covers': NANO_BANANA_2,
  'nbp-funnel-adaptive': NANO_BANANA_2,
  'nbp-funnel': NANO_BANANA_2,
  'gpt-covers': GPT_IMAGE_2,
  'gpt-funnel-adaptive': GPT_IMAGE_2,
  'seedvr2-upscale': {
    title: 'SeedVR2 7B (fp8)',
    nodeModel: 'seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors',
  },
  // правки собираются из шаблонов воронки (NBP) и пары изображений (GPT)
  'nbp-edit': NANO_BANANA_2,
  'gpt-edit': GPT_IMAGE_2,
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
