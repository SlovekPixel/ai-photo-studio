import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import type {
  GenerationJobSummaryType,
  GenerationJobType,
  GenerationSourceType,
} from 'types/generations';
import type { SelectablePhotoType } from '~/hooks/usePhotoSelection';

/** Как генерацию узнают: по её названию; у старых, без названия, — по сценарию. */
export const jobTitleOf = (job: Pick<GenerationJobSummaryType, 'name' | 'workflow'>): string =>
  job.name ?? GENERATION_WORKFLOW_TITLES[job.workflow];

/** Какие задачи перезапущены: «задачи 2», «задач 1, 3». Номера — с 0. */
export const describeRerunTasks = (itemIndexes: readonly number[]): string =>
  `${itemIndexes.length === 1 ? 'задачи' : 'задач'} ${itemIndexes.map((index) => index + 1).join(', ')}`;

/** Где взять файл исходника: фото набора или изображение формы запуска. */
export const toSourcePath = (jobId: string, source: GenerationSourceType): string =>
  source.kind === 'photo'
    ? `photo-sets/${source.setId}/photos/${source.photoId}`
    : `generations/jobs/${jobId}/inputs/${source.field}`;

/** Результат лежит в папке генерации в наборе галереи; у перезапуска задачи — в папке исходной. */
export const toResultPath = (job: Pick<GenerationJobSummaryType, 'results'>, fileId: string) =>
  `photo-sets/${job.results.setId}/runs/${job.results.runId}/files/${fileId}`;

/** Сохранённые результаты генерации — в порядке задач; у перезапуска — только его собственный. */
export const resultPhotosOf = (job: Pick<GenerationJobType, 'items'>): SelectablePhotoType[] =>
  job.items.flatMap(({ result }) =>
    result?.fileId ? [{ id: result.fileId, name: result.name }] : [],
  );
