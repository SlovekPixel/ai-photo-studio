import {
  GENERATION_INPUT_FIELDS,
  type GenerationInputFieldName,
  type GenerationModelVersion,
} from 'constants/generations';
import type {
  RerunInputType,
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

/** Перезапуск задач другой генерации, а не запуск сценария из формы. */
export const isRerunInput = (input: StoredGenerationInputType): input is RerunInputType =>
  'rerun' in input;

/** Перезапуск, записанный, когда перезапускали по одной задаче. */
interface LegacyRerunRefType {
  jobId: string;
  itemIndex: number;
  taskIndex: number;
}

/**
 * Вход генерации из БД. Перезапуски раньше записывались по одной задаче — приводим их к списку задач,
 * чтобы дальше код знал только один вид.
 */
export const parseStoredInput = (raw: string): StoredGenerationInputType => {
  const input = JSON.parse(raw) as StoredGenerationInputType;
  if (!isRerunInput(input) || 'tasks' in input.rerun) return input;

  const { jobId, itemIndex, taskIndex } = input.rerun as unknown as LegacyRerunRefType;

  return { ...input, rerun: { jobId, tasks: [{ itemIndex, taskIndex }] } };
};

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

/** Чьи задачи перезапускает генерация — для истории; null — обычный запуск. */
export const rerunOf = (
  input: StoredGenerationInputType,
): { jobId: string; itemIndexes: number[] } | null =>
  isRerunInput(input)
    ? {
        jobId: input.rerun.jobId,
        itemIndexes: input.rerun.tasks.map(({ itemIndex }) => itemIndex),
      }
    : null;

/** Общие настройки генерации для истории: промпт (у воронки он у каждой задачи свой) и ширина апскейла. */
export const describeInput = (
  input: StoredGenerationInputType,
): { prompt: string | null; width: number | null; model?: GenerationModelVersion } => ({
  prompt: 'prompt' in input ? input.prompt : null,
  width: 'width' in input ? input.width : null,
  ...('model' in input && input.model ? { model: input.model } : {}),
});
