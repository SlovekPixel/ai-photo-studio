import { GENERATION_INPUT_FIELDS, type GenerationInputFieldName } from 'constants/generations';
import type {
  RerunInputType,
  RerunRefType,
  StoredGenerationInputType,
  StoredImageType,
} from '~/modules/generations/domain/types/generation-input.type';

/** Изображения из формы — в хранилище под generations/<ID генерации>/<имя>, пока жива генерация. */
export const toStoredInputsPrefix = (jobId: string): string => `generations/${jobId}`;

export const toStoredImageKey = (jobId: string, fileName: string): string =>
  `${toStoredInputsPrefix(jobId)}/${fileName}`;

export interface StoredInputFileType {
  field: GenerationInputFieldName;
  image: StoredImageType;
}

/** Перезапуск задачи другой генерации, а не запуск сценария из формы. */
export const isRerunInput = (input: StoredGenerationInputType): input is RerunInputType =>
  'rerun' in input;

/**
 * Изображения формы генерации по полям — в порядке полей формы. У перезапуска это файлы
 * исходной генерации: лежат под её ID и удаляются вместе с ней.
 */
export const storedImagesOf = (input: StoredGenerationInputType): StoredInputFileType[] => {
  const fields = input as Partial<Record<GenerationInputFieldName, StoredImageType | null>>;

  return GENERATION_INPUT_FIELDS.flatMap((field) => {
    const image = fields[field];

    return image ? [{ field, image }] : [];
  });
};

/** Есть ли у генерации изображения формы — их убирают, если генерация так и не началась. */
export const hasStoredImages = (input: StoredGenerationInputType): boolean =>
  storedImagesOf(input).length > 0;

/**
 * В чьей папке results/ лежат результаты генерации. Обычно — в своей: у папки и генерации один ID.
 * Перезапуск задачи пишет в папку исходной генерации.
 */
export const resultsRunOf = (jobId: string, input: StoredGenerationInputType): string =>
  isRerunInput(input) ? input.rerun.jobId : jobId;

/** Чью задачу перезапускает генерация — для истории; null — обычный запуск. */
export const rerunOf = (
  input: StoredGenerationInputType,
): Pick<RerunRefType, 'jobId' | 'itemIndex'> | null =>
  isRerunInput(input) ? { jobId: input.rerun.jobId, itemIndex: input.rerun.itemIndex } : null;

/**
 * Общие настройки генерации для истории: название, промпт (у воронки он у каждой задачи свой)
 * и ширина апскейла. У генераций, записанных до появления названий, названия во входе нет.
 */
export const describeInput = (
  input: StoredGenerationInputType,
): { name: string | null; prompt: string | null; width: number | null } => ({
  name: (input as { name?: string | null }).name ?? null,
  prompt: 'prompt' in input ? input.prompt : null,
  width: 'width' in input ? input.width : null,
});
