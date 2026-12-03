import type { GenerationModelVersion } from 'constants/generations';
import type { ImageMimeType } from 'constants/images';
import type {
  CoversGenerationType,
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
  sourceFolder?: string;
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
  'seedream-covers': CoversGenerationType & { baseImage?: UploadedImageType };
  'nbp-funnel-adaptive': FunnelAdaptiveGenerationType;
  'gpt-funnel-adaptive': FunnelAdaptiveGenerationType;
  'seedream-funnel-adaptive': FunnelAdaptiveGenerationType;
  'nbp-funnel': FunnelGenerationType & {
    firstImage?: UploadedImageType;
    secondImage?: UploadedImageType;
  };
  'seedvr2-upscale': UpscaleGenerationType;
}

type StoredCoversType = Omit<CoversGenerationType, 'baseImagePhotoId'> & {
  baseImage: StoredImageType;
};

/**
 * Запуск, как он ждёт очереди в БД: файлы уже в хранилище, вместо них — ключи. Изображение формы,
 * взятое из галереи, к этому времени скопировано к генерации, как и загруженное.
 */
export interface StoredInputsType {
  'nbp-covers': StoredCoversType;
  'gpt-covers': StoredCoversType;
  'seedream-covers': StoredCoversType;
  'nbp-funnel-adaptive': FunnelAdaptiveGenerationType;
  'gpt-funnel-adaptive': FunnelAdaptiveGenerationType;
  'seedream-funnel-adaptive': FunnelAdaptiveGenerationType;
  'nbp-funnel': Omit<FunnelGenerationType, 'image1PhotoId' | 'image2PhotoId'> & {
    firstImage: StoredImageType;
    secondImage: StoredImageType | null;
  };
  'seedvr2-upscale': UpscaleGenerationType;
}

/** Задача исходной генерации, которую перезапускают. */
export interface RerunTaskRefType {
  /** Номер задачи в исходной генерации, с 0. */
  itemIndex: number;
  /** Номер, по которому сценарий выбрал ветку шаблона при исходном запуске: перезапуск идёт по той же. */
  taskIndex: number;
}

/** Задачи исходной генерации, которые перезапускают. Исходная — всегда массовая, не другой перезапуск. */
export interface RerunRefType {
  /** Исходная генерация: в её папку ложатся новые результаты. */
  jobId: string;
  /** По порядку задач исходной генерации. */
  tasks: RerunTaskRefType[];
}

/**
 * Перезапуск задач с другим промптом: сценарий — тот же (workflow генерации), изображения
 * формы — те же файлы исходной генерации, фото наборов — из её задач. Новый только промпт.
 */
export interface RerunInputType {
  rerun: RerunRefType;
  prompt: string;
  model?: GenerationModelVersion;
  baseImage?: StoredImageType;
  firstImage?: StoredImageType;
  secondImage?: StoredImageType | null;
}

export type StoredGenerationInputType = StoredInputsType[GenerationWorkflowType] | RerunInputType;
