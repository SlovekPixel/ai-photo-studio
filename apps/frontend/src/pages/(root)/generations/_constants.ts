import type { FormRule } from 'antd';
import {
  GENERATION_NAME_MAX_LENGTH,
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

export const generationNameRules: FormRule[] = [
  { required: true, whitespace: true, message: 'Введите название генерации' },
  {
    max: GENERATION_NAME_MAX_LENGTH,
    message: `Название — не длиннее ${GENERATION_NAME_MAX_LENGTH} символов`,
  },
];

export const promptRules = (requiredMessage: string): FormRule[] => [
  { required: true, whitespace: true, message: requiredMessage },
  { max: PROMPT_MAX_LENGTH, message: `Промпт — не длиннее ${PROMPT_MAX_LENGTH} символов` },
];

export const imageRules = (requiredMessage?: string): FormRule[] => [
  ...(requiredMessage ? [{ required: true, message: requiredMessage }] : []),
  {
    // фото из галереи сервер проверил при загрузке — здесь проверяется только файл с компьютера
    validator: async (_, file: unknown) => {
      if (!(file instanceof File)) return;
      if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.type))
        throw new Error('Нужно изображение PNG, JPEG или WebP');
      if (file.size > IMAGE_MAX_SIZE_BYTES)
        throw new Error(`Изображение — не больше ${IMAGE_MAX_SIZE_MB} МБ`);
    },
  },
];
