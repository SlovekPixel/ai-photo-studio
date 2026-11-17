import type { ImageMimeType } from 'constants/images';
import type {
  CoversGenerationType,
  EditGenerationType,
  FunnelAdaptiveGenerationType,
  FunnelGenerationType,
  GenerationWorkflowType,
  UpscaleGenerationType,
} from 'types/generations';

/** Изображение, загруженное пользователем через форму. */
export interface UploadedImageType {
  originalName: string;
  mimeType: string;
  data: Buffer;
}

/**
 * Изображение из формы: лежит в хранилище под generations/<ID генерации>/, пока жива генерация, —
 * по нему история показывает, что было на входе. Не началась генерация — удаляется сразу.
 */
export interface StoredImageType {
  key: string;
  /** Уникальное имя во входной папке ComfyUI. */
  fileName: string;
  /** Как файл назывался у пользователя. */
  originalName: string;
  mimeType: ImageMimeType;
  size: number;
}

/** Запуск, как его прислал пользователь: поля формы и файлы. */
export interface GenerationRequestsType {
  'nbp-covers': CoversGenerationType & { baseImage?: UploadedImageType };
  'gpt-covers': CoversGenerationType & { baseImage?: UploadedImageType };
  'nbp-funnel-adaptive': FunnelAdaptiveGenerationType;
  'gpt-funnel-adaptive': FunnelAdaptiveGenerationType;
  'nbp-funnel': FunnelGenerationType & {
    firstImage?: UploadedImageType;
    secondImage?: UploadedImageType;
  };
  'seedvr2-upscale': UpscaleGenerationType;
  'nbp-edit': EditGenerationType;
  'gpt-edit': EditGenerationType;
}

/** Запуск, как он ждёт очереди в БД: файлы уже в хранилище, вместо них — ключи. */
export interface StoredInputsType {
  'nbp-covers': CoversGenerationType & { baseImage: StoredImageType };
  'gpt-covers': CoversGenerationType & { baseImage: StoredImageType };
  'nbp-funnel-adaptive': FunnelAdaptiveGenerationType;
  'gpt-funnel-adaptive': FunnelAdaptiveGenerationType;
  'nbp-funnel': FunnelGenerationType & {
    firstImage: StoredImageType;
    secondImage: StoredImageType | null;
  };
  'seedvr2-upscale': UpscaleGenerationType;
  /** Правленый результат уже в хранилище — во входе только ссылка на него. */
  'nbp-edit': EditGenerationType;
  'gpt-edit': EditGenerationType;
}

export type StoredGenerationInputType = StoredInputsType[GenerationWorkflowType];
