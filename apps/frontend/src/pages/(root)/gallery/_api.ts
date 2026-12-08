import type {
  CategoryBodyType,
  CategoryType,
  CreatePhotoSetType,
  DeletePhotosType,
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
import { api, type ApiContext } from '~/apiInstance';

// часть папки до 64 МБ по медленной сети идёт дольше стандартных 10 секунд ky
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
// фото до 30 МБ
const PHOTO_TIMEOUT_MS = 2 * 60_000;
// бэкенд удаляет фото из S3 по одному — набор на тысячи фото дольше 10 секунд
const DELETE_TIMEOUT_MS = 5 * 60_000;

/** Вся галерея: подкатегории и наборы — из них строится дерево папок. */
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

/** Подкатегория — сразу в обоих разделах. */
export const createCategory = async (payload: CategoryBodyType) =>
  api.post('photo-set-categories', { json: payload }).json<CategoryType>();

export const renameCategory = async (id: string, payload: CategoryBodyType) =>
  api.patch(`photo-set-categories/${id}`, { json: payload }).json<CategoryType>();

export const deleteCategory = async (id: string) => {
  await api.delete(`photo-set-categories/${id}`);
};

/** Часть папки — multipart, поле files. */
export const uploadPhotos = async (id: string, files: File[], signal: AbortSignal) => {
  const body = new FormData();
  for (const file of files) body.append('files', file);

  return api
    .post(`photo-sets/${id}/photos`, { body, signal, timeout: UPLOAD_TIMEOUT_MS })
    .json<PhotosUploadResultType>();
};

/** Отобранные фото — часть до PHOTO_DELETE_BATCH_MAX_FILES за запрос. */
export const deletePhotos = async (setId: string, payload: DeletePhotosType) =>
  api
    .post(`photo-sets/${setId}/photos/delete`, { json: payload, timeout: DELETE_TIMEOUT_MS })
    .json<PhotoDeletionResultType>();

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
  api
    .get(path, {
      signal,
      timeout: PHOTO_TIMEOUT_MS,
      context,
      priority: context.photoPreload ? 'low' : undefined,
    })
    .blob();

export const getResultRun = async (setId: string, runId: string) =>
  api.get(`photo-sets/${setId}/runs/${runId}`).json<ResultRunDetailsType>();

/**
 * Одноразовый пропуск на скачивание архива результатов: fileIds — только эти, без них — все.
 * Ссылку на архив собирает toRunArchiveUrl.
 */
export const createRunArchiveTicket = async (setId: string, runId: string, fileIds?: string[]) =>
  api
    .post(`photo-sets/${setId}/runs/${runId}/archive-ticket`, { json: { fileIds } })
    .json<ResultRunArchiveTicketType>();
