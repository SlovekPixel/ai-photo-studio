import type { CoversWorkflowName, FunnelAdaptiveWorkflowName } from 'constants/generations';
import type {
  PhotoSetsListType,
  ResultFileDeletionResultType,
  ResultRunArchiveTicketType,
} from 'types/gallery';
import type {
  CoversGenerationType,
  FunnelAdaptiveGenerationType,
  FunnelGenerationType,
  GenerationJobEventType,
  GenerationJobsPageType,
  GenerationJobsQueryType,
  GenerationJobType,
  GenerationsStatusType,
  RerunTasksType,
  UpscaleGenerationType,
} from 'types/generations';
import { api, type ApiContext } from '~/apiInstance';
import { openEventStream } from '~/eventStream';
import type { GalleryPhotoRefType } from '~/helpers/generationDraft';

/** Изображение формы: файл с компьютера или фото, отобранное в галерее. */
export type FormImageType = File | GalleryPhotoRefType;

/**
 * Поля формы и изображения → multipart. Изображение-файл уходит файлом, фото галереи — своим ID
 * в поле <имя>PhotoId; пустые необязательные поля не отправляются, отбор фото — строкой через запятую.
 */
const toFormData = (
  fields: Record<string, string | string[] | undefined>,
  images: Record<string, { photoIdField: string; image: FormImageType | undefined }>,
) => {
  const formData = new FormData();

  for (const [name, value] of Object.entries(fields))
    if (value !== undefined) formData.append(name, Array.isArray(value) ? value.join(',') : value);
  for (const [name, { photoIdField, image }] of Object.entries(images)) {
    if (image instanceof File) formData.append(name, image);
    else if (image) formData.append(photoIdField, image.id);
  }

  return formData;
};

/** Наборы галереи — исходники и место для результатов. */
export const getPhotoSets = async () => api.get('photo-sets').json<PhotoSetsListType>();

export const getGenerationsStatus = async () =>
  api.get('generations/status').json<GenerationsStatusType>();

// изображения до 20–30 МБ по медленной сети идут дольше стандартных 10 секунд ky
const FILE_TIMEOUT_MS = 2 * 60_000;

/** История генераций постранично; mine — только свои. */
export const getGenerationJobs = async (query: GenerationJobsQueryType) =>
  api.get('generations/jobs', { searchParams: query }).json<GenerationJobsPageType>();

/** Генерация целиком: задачи с входом и результатом. */
export const getGenerationJob = async (id: string) =>
  api.get(`generations/jobs/${id}`).json<GenerationJobType>();

export const stopGenerationJob = async (id: string) =>
  api.post(`generations/jobs/${id}/stop`).json<GenerationJobType>();

export const deleteGenerationJob = async (id: string) => {
  await api.delete(`generations/jobs/${id}`);
};

/**
 * Задача закончившейся генерации ещё раз — тем же сценарием, на тех же изображениях, с другим промптом.
 * Это новая генерация в очереди; результат ляжет в папку исходной рядом с прежним. index — с 0.
 */
export const rerunGenerationTasks = async (id: string, payload: RerunTasksType) =>
  api.post(`generations/jobs/${id}/rerun`, { json: payload }).json<GenerationJobType>();

/**
 * Пропуск на архив результатов генерации: fileIds — только эти. Результаты лежат в папке генерации
 * в наборе галереи, поэтому и архив — галереи; ссылку на него собирает toRunArchiveUrl.
 */
export const createRunArchiveTicket = async (setId: string, runId: string, fileIds?: string[]) =>
  api
    .post(`photo-sets/${setId}/runs/${runId}/archive-ticket`, { json: { fileIds } })
    .json<ResultRunArchiveTicketType>();

/** Пропуск на один архив выбранных результатов разных генераций — например, из ленты последних. */
export const createResultsArchiveTicket = async (fileIds: string[]) =>
  api.post('results/archive-ticket', { json: { fileIds } }).json<ResultRunArchiveTicketType>();

/** Один результат: из папки генерации в наборе, а в истории задача остаётся с пометкой «удалён». */
export const deleteGenerationResult = async (id: string, fileId: string) =>
  api.delete(`generations/jobs/${id}/results/${fileId}`).json<ResultFileDeletionResultType>();

/**
 * Файл для просмотра: фото набора, изображение формы или результат. <img> не умеет слать access-токен,
 * поэтому fetch; ответ кэширует сам браузер.
 */
export const getFileBlob = async (path: string, signal: AbortSignal, context: ApiContext = {}) =>
  api.get(path, { signal, timeout: FILE_TIMEOUT_MS, context }).blob();

export type CoversFormValuesType = Omit<CoversGenerationType, 'baseImagePhotoId'> & {
  baseImage: FormImageType;
};

export const startCovers = async (
  workflow: CoversWorkflowName,
  { baseImage, ...fields }: CoversFormValuesType,
) =>
  api
    .post(`generations/${workflow}`, {
      body: toFormData(fields, {
        baseImage: { photoIdField: 'baseImagePhotoId', image: baseImage },
      }),
    })
    .json<GenerationJobType>();

export const startFunnelAdaptive = async (
  workflow: FunnelAdaptiveWorkflowName,
  values: FunnelAdaptiveGenerationType,
) => api.post(`generations/${workflow}`, { json: values }).json<GenerationJobType>();

export type FunnelFormValuesType = Omit<FunnelGenerationType, 'image1PhotoId' | 'image2PhotoId'> & {
  image1: FormImageType;
  image2?: FormImageType;
};

export const startFunnel = async ({ image1, image2, ...fields }: FunnelFormValuesType) =>
  api
    .post('generations/nbp-funnel', {
      body: toFormData(fields, {
        image1: { photoIdField: 'image1PhotoId', image: image1 },
        image2: { photoIdField: 'image2PhotoId', image: image2 },
      }),
    })
    .json<GenerationJobType>();

export const startUpscale = async (values: UpscaleGenerationType) =>
  api.post('generations/seedvr2-upscale', { json: values }).json<GenerationJobType>();

/** Ход генерации: снимок, затем изменения. Поток закрывает сервер — по окончании или по сроку токена. */
export async function* watchGenerationJob(
  id: string,
  signal: AbortSignal,
): AsyncGenerator<GenerationJobEventType> {
  for await (const { data } of await openEventStream(`generations/jobs/${id}/events`, signal))
    yield JSON.parse(data) as GenerationJobEventType;
}
