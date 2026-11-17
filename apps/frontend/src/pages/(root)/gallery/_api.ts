import type { GenerationEditWorkflowName } from 'constants/generations';
import type {
  CopyPhotosType,
  CreatePhotoSetType,
  PhotoDeletionResultType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotosUploadResultType,
  RenamePhotoSetType,
  ResultFileDeletionResultType,
  ResultRunArchiveTicketType,
  ResultRunDetailsType,
} from 'types/gallery';
import type { EditGenerationType, GenerationJobType } from 'types/generations';
import { api, type ApiContext } from '~/apiInstance';

// часть папки до 64 МБ по медленной сети идёт дольше стандартных 10 секунд ky
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
// фото до 30 МБ
const PHOTO_TIMEOUT_MS = 2 * 60_000;
// часть отобранных фото копирует само хранилище, но 50 копий до 30 МБ — дольше 10 секунд
const COPY_TIMEOUT_MS = 2 * 60_000;
// бэкенд удаляет фото из S3 по одному — набор на тысячи фото дольше 10 секунд
const DELETE_TIMEOUT_MS = 5 * 60_000;

export const getPhotoSets = async () => api.get('photo-sets').json<PhotoSetsListType>();

export const getPhotoSet = async (id: string) =>
  api.get(`photo-sets/${id}`).json<PhotoSetDetailsType>();

export const createPhotoSet = async (payload: CreatePhotoSetType) =>
  api.post('photo-sets', { json: payload }).json<PhotoSetType>();

/** Новое название; файлы остаются в прежней папке бакета. */
export const renamePhotoSet = async (id: string, payload: RenamePhotoSetType) =>
  api.patch(`photo-sets/${id}`, { json: payload }).json<PhotoSetType>();

export const deletePhotoSet = async (id: string) => {
  await api.delete(`photo-sets/${id}`, { timeout: DELETE_TIMEOUT_MS });
};

/** Часть папки — multipart, поле files. */
export const uploadPhotos = async (id: string, files: File[], signal: AbortSignal) => {
  const body = new FormData();
  for (const file of files) body.append('files', file);

  return api
    .post(`photo-sets/${id}/photos`, { body, signal, timeout: UPLOAD_TIMEOUT_MS })
    .json<PhotosUploadResultType>();
};

/** Часть отобранных фото другого набора — копиями в этот набор. */
export const copyPhotos = async (setId: string, payload: CopyPhotosType, signal: AbortSignal) =>
  api
    .post(`photo-sets/${setId}/photos/copy`, { json: payload, signal, timeout: COPY_TIMEOUT_MS })
    .json<PhotosUploadResultType>();

export const deletePhoto = async (setId: string, photoId: string) =>
  api.delete(`photo-sets/${setId}/photos/${photoId}`).json<PhotoDeletionResultType>();

/**
 * Один результат генерации: архив дальше собирается без него. Удаляется через генерации, как и папка целиком:
 * в истории задача остаётся с пометкой «удалён». У папки результатов и генерации один ID.
 */
export const deleteResultFile = async (runId: string, fileId: string) =>
  api.delete(`generations/jobs/${runId}/results/${fileId}`).json<ResultFileDeletionResultType>();

/**
 * Генерация удаляется целиком, как со страницы истории: результаты в наборе, изображения формы
 * и запись в истории. У папки результатов и генерации один ID.
 */
export const deleteGeneration = async (id: string) => {
  await api.delete(`generations/jobs/${id}`);
};

/**
 * Файл фото или результата — путь из toFilesPath. <img> не умеет слать access-токен,
 * поэтому fetch; ответ кэширует сам браузер.
 */
export const getFileBlob = async (path: string, signal: AbortSignal, context: ApiContext = {}) =>
  api.get(path, { signal, timeout: PHOTO_TIMEOUT_MS, context }).blob();

export const getResultRun = async (setId: string, runId: string) =>
  api.get(`photo-sets/${setId}/runs/${runId}`).json<ResultRunDetailsType>();

/**
 * Точечная правка одного результата — генерация, которая кладёт правленый файл в папку той же генерации.
 * Встаёт в очередь, как любая генерация.
 */
export const startResultEdit = async (
  workflow: GenerationEditWorkflowName,
  payload: EditGenerationType,
) => api.post(`generations/${workflow}`, { json: payload }).json<GenerationJobType>();

/** Ход правки опросом: поток событий для одной короткой задачи не нужен. Ошибки опроса не всплывают. */
export const getGenerationJob = async (id: string) =>
  api
    .get(`generations/jobs/${id}`, { context: { skipErrorToast: true } })
    .json<GenerationJobType>();

/** Одноразовый пропуск на скачивание архива результатов — ссылку на архив собирает toRunArchiveUrl. */
export const createRunArchiveTicket = async (setId: string, runId: string) =>
  api.post(`photo-sets/${setId}/runs/${runId}/archive-ticket`).json<ResultRunArchiveTicketType>();
