import type { FormRule } from 'antd';
import {
  GENERATION_CONCURRENCY,
  type GenerationWorkflowName,
  IMAGE_MAX_SIZE_BYTES,
  IMAGE_MAX_SIZE_MB,
  PROMPT_MAX_LENGTH,
} from 'constants/generations';
import { IMAGE_MIME_TYPES } from 'constants/images';
import type { GenerationItemStatusType, GenerationJobStatusType } from 'types/generations';

export const DATE_TIME_FORMAT = 'DD.MM.YYYY HH:mm';
/** Сколько своих генераций видно на странице сценария — остальные в истории. */
export const RECENT_JOBS_COUNT = 10;
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(',');

const CONCURRENCY_NOTE = `по ${GENERATION_CONCURRENCY} задач в Comfy Cloud сразу`;

export const WORKFLOW_DESCRIPTIONS: Record<GenerationWorkflowName, string> = {
  'nbp-covers': `Базовое изображение с каждым фото набора, Nano Banana, ${CONCURRENCY_NOTE}.`,
  'nbp-funnel-adaptive':
    `Каждое фото набора 1 со всеми фото набора 2, Nano Banana, ${CONCURRENCY_NOTE}. ` +
    'Результаты — в наборе 2, в подпапках по именам фото набора 1.',
  'nbp-funnel': `Одно-два изображения и несколько промптов — по картинке на промпт, Nano Banana, ${CONCURRENCY_NOTE}.`,
  'gpt-covers': `Базовое изображение с каждым фото набора, GPT Image, ${CONCURRENCY_NOTE}.`,
  'gpt-funnel-adaptive':
    `Каждое фото набора 1 с каждым фото набора 2, GPT Image, ${CONCURRENCY_NOTE}. ` +
    'Результаты — в наборе 1, в подпапках по именам его фото.',
  'seedvr2-upscale': `Увеличение каждого фото набора до минимальной ширины, SeedVR2, ${CONCURRENCY_NOTE}.`,
};

export const JOB_STATUS_META: Record<GenerationJobStatusType, { label: string; color: string }> = {
  queued: { label: 'В очереди', color: 'gold' },
  running: { label: 'Идёт', color: 'processing' },
  stopping: { label: 'Останавливается', color: 'warning' },
  completed: { label: 'Готово', color: 'success' },
  stopped: { label: 'Остановлена', color: 'default' },
  failed: { label: 'Прервана ошибкой', color: 'error' },
};

export const ITEM_STATUS_META: Record<GenerationItemStatusType, { label: string; color: string }> =
  {
    pending: { label: 'Ждёт', color: 'default' },
    uploading: { label: 'Загрузка', color: 'processing' },
    queued: { label: 'В очереди ComfyUI', color: 'processing' },
    running: { label: 'Генерируется', color: 'processing' },
    saving: { label: 'Сохранение', color: 'processing' },
    done: { label: 'Готово', color: 'success' },
    failed: { label: 'Ошибка', color: 'error' },
    skipped: { label: 'Не запущена', color: 'default' },
  };

// Те же правила и тексты, что у бэкенда (packages/types/generations): ошибку видно до отправки,
// а бэкенд всё равно перепроверяет.
export const photoSetRules = (requiredMessage: string): FormRule[] => [
  { required: true, message: requiredMessage },
];

export const promptRules = (requiredMessage: string): FormRule[] => [
  { required: true, whitespace: true, message: requiredMessage },
  { max: PROMPT_MAX_LENGTH, message: `Промпт — не длиннее ${PROMPT_MAX_LENGTH} символов` },
];

export const imageRules = (requiredMessage?: string): FormRule[] => [
  ...(requiredMessage ? [{ required: true, message: requiredMessage }] : []),
  {
    validator: async (_, file: File | undefined) => {
      if (!file) return;
      if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.type))
        throw new Error('Нужно изображение PNG, JPEG или WebP');
      if (file.size > IMAGE_MAX_SIZE_BYTES)
        throw new Error(`Изображение — не больше ${IMAGE_MAX_SIZE_MB} МБ`);
    },
  },
];
