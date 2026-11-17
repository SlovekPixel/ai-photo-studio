import { GENERATION_INPUT_FIELDS, type GenerationInputFieldName } from 'constants/generations';
import type {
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

/** Изображения формы генерации по полям — в порядке полей формы. */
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
 * Правка пишет в папку генерации, чей результат правит, — её ID у правки во входе.
 */
export const resultsRunOf = (jobId: string, input: StoredGenerationInputType): string =>
  'runId' in input ? input.runId : jobId;

/** Общие настройки генерации для истории: промпт (у воронки он у каждой задачи свой) и ширина апскейла. */
export const describeInput = (
  input: StoredGenerationInputType,
): { prompt: string | null; width: number | null } => ({
  prompt: 'prompt' in input ? input.prompt : null,
  width: 'width' in input ? input.width : null,
});
