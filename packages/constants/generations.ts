/** Сценарии генерации — вкладки Python-версии (web/main.py) один к одному. */
export const GENERATION_WORKFLOWS = [
  'nbp-covers',
  'nbp-funnel-adaptive',
  'nbp-funnel',
  'gpt-covers',
  'gpt-funnel-adaptive',
  'seedream-covers',
  'seedream-funnel-adaptive',
  'seedvr2-upscale',
] as const;

export type GenerationWorkflowName = (typeof GENERATION_WORKFLOWS)[number];

/** Обложки — базовое изображение с каждым фото набора; у моделей форма одна. */
export const COVERS_WORKFLOWS = ['nbp-covers', 'gpt-covers', 'seedream-covers'] as const;

export type CoversWorkflowName = (typeof COVERS_WORKFLOWS)[number];

/** Адаптив воронки — каждое фото набора 1 с каждым фото набора 2; у моделей форма одна. */
export const FUNNEL_ADAPTIVE_WORKFLOWS = [
  'nbp-funnel-adaptive',
  'gpt-funnel-adaptive',
  'seedream-funnel-adaptive',
] as const;

export type FunnelAdaptiveWorkflowName = (typeof FUNNEL_ADAPTIVE_WORKFLOWS)[number];

/**
 * Сценарии с промптом: задачу их генерации можно перезапустить с другим промптом —
 * тем же сценарием, на тех же изображениях. У апскейла промпта нет.
 */
export const GENERATION_PROMPT_WORKFLOWS: readonly GenerationWorkflowName[] = [
  'nbp-covers',
  'nbp-funnel-adaptive',
  'nbp-funnel',
  'gpt-covers',
  'gpt-funnel-adaptive',
  'seedream-covers',
  'seedream-funnel-adaptive',
];

export const GENERATION_WORKFLOW_TITLES: Record<GenerationWorkflowName, string> = {
  'nbp-covers': 'Обложки (Nano Banana 2)',
  'nbp-funnel-adaptive': 'Адаптив воронки (Nano Banana 2)',
  'nbp-funnel': 'Воронка (Nano Banana 2)',
  'gpt-covers': 'Обложки (GPT)',
  'gpt-funnel-adaptive': 'Адаптив воронки (GPT)',
  'seedream-covers': 'Обложки (Seedream)',
  'seedream-funnel-adaptive': 'Адаптив воронки (Seedream)',
  'seedvr2-upscale': 'Апскейл (SeedVR2)',
};

/** Чем генерирует сценарий: модель и разрешение результата, если оно у неё настраивается. */
export interface GenerationModelType {
  /** Как модель показывается пользователю. */
  title: string;
  /** Значение model в узле шаблона ComfyUI — по нему тест сверяет, что на странице правда. */
  nodeModel: string;
  /** Разрешение результата — у Nano Banana и Seedream. */
  resolution?: string;
  /** Пресет размера в узле шаблона — у Seedream разрешение задано им, а не полем resolution. */
  nodeSizePreset?: string;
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

const SEEDREAM_5_5: GenerationModelType = {
  title: 'Seedream 5.5 (ByteDance)',
  nodeModel: 'seedream 5.5',
  resolution: '2K, 1776×2368 (3:4)',
  nodeSizePreset: '(2K) 1776x2368 (3:4)',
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
  'seedream-covers': SEEDREAM_5_5,
  'seedream-funnel-adaptive': SEEDREAM_5_5,
  'seedvr2-upscale': {
    title: 'SeedVR2 7B (fp8)',
    nodeModel: 'seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors',
  },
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

/** Задач в одном перезапуске — не больше, чем в генерации. */
export const RERUN_MAX_TASKS = 10_000;

/** Несколько промптов в одном поле разделяются пустой строкой. */
export const PROMPTS_SEPARATOR = /\n\s*\n+/;

export const IMAGE_MAX_SIZE_MB = 20;
export const IMAGE_MAX_SIZE_BYTES = IMAGE_MAX_SIZE_MB * 1024 * 1024;
