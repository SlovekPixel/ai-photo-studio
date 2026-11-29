import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import type { GenerationJobSummaryType, GenerationSourceType } from 'types/generations';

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

export const UPSCALE_PATH = '/generations/seedvr2-upscale';

export const upscaleResultLocation = (id: string) =>
  ({
    pathname: UPSCALE_PATH,
    search: `?${new URLSearchParams({ result: id })}`,
  }) as const;
