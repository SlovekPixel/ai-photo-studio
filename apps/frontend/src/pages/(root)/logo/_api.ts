import type { SvgPlacementType } from 'constants/logo-overlay';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import type {
  LogoPhotosResultType,
  LogoRunDetailsType,
  LogoRunsListType,
  LogoRunType,
  LogoStorageResultType,
} from 'types/logo-overlay';
import { api, type ApiContext, PREFIX_URL } from '~/apiInstance';

// часть фото бэкенд не только принимает, но и обрабатывает — дольше стандартных 10 секунд ky
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
// фото до 10 МБ
const PHOTO_TIMEOUT_MS = 2 * 60_000;

/** «Архивы»: свои, а администратору — всех; новые первыми. */
export const getLogoRuns = async () => api.get('logo-runs').json<LogoRunsListType>();

/** Новый пустой запуск: фото в него уходят частями. */
export const createLogoRun = async () => api.post('logo-runs').json<LogoRunType>();

export interface SvgRunInputType {
  raster: Blob;
  placement: SvgPlacementType;
}

export const createSvgRun = async ({ raster, placement }: SvgRunInputType) => {
  const body = new FormData();
  body.append('overlay', raster, 'overlay.png');
  const searchParams = {
    height: String(placement.height),
    x: String(placement.x),
    y: String(placement.y),
  };

  return api
    .post('logo-runs/svg', { body, searchParams, timeout: UPLOAD_TIMEOUT_MS })
    .json<LogoRunType>();
};

export const getLogoRun = async (id: string) =>
  api.get(`logo-runs/${id}`).json<LogoRunDetailsType>();

/** Часть фото — multipart, поле files: бэкенд сразу накладывает логотип и хранит только результат. */
export const addLogoPhotos = async (id: string, files: File[], signal: AbortSignal) => {
  const body = new FormData();
  for (const file of files) body.append('files', file);

  return api
    .post(`logo-runs/${id}/photos`, { body, signal, timeout: UPLOAD_TIMEOUT_MS })
    .json<LogoPhotosResultType>();
};

/**
 * Запуск закончился или отменён: у пользователя один запуск за раз — после этого можно начать следующий.
 * Не дошло — запуск освободится сам через 2 минуты, поэтому ошибку не показываем.
 */
export const finishLogoRun = async (id: string) => {
  await api.post(`logo-runs/${id}/finish`, {
    context: { skipErrorToast: true },
    timeout: UPLOAD_TIMEOUT_MS,
  });
};

export const deleteLogoFiles = async (id: string, fileIds: string[]) =>
  api.post(`logo-runs/${id}/files/delete`, { json: { fileIds } }).json<LogoStorageResultType>();

export const deleteLogoRun = async (id: string) =>
  api.delete(`logo-runs/${id}`).json<LogoStorageResultType>();

/** Одноразовый пропуск на ZIP запуска: fileIds — только эти фото, без них — все. */
export const createLogoArchiveTicket = async (id: string, fileIds?: string[]) =>
  api
    .post(`logo-runs/${id}/archive-ticket`, { json: { fileIds } })
    .json<ResultRunArchiveTicketType>();

/** Ссылка на ZIP: браузер качает по ней сам, без access-токена — доступ даёт пропуск. */
export const toLogoArchiveUrl = (id: string, ticket: string): string =>
  `${PREFIX_URL}/logo-runs/${id}/archive?ticket=${encodeURIComponent(ticket)}`;

export const toLogoFilePath = (runId: string, fileId: string): string =>
  `logo-runs/${runId}/files/${fileId}`;

/** Фото с логотипом: <img> не умеет слать access-токен, поэтому fetch. */
export const getLogoFileBlob = async (
  path: string,
  signal: AbortSignal,
  context: ApiContext = {},
) =>
  api
    .get(path, {
      signal,
      timeout: PHOTO_TIMEOUT_MS,
      context,
      priority: context.photoPreload ? 'low' : undefined,
    })
    .blob();
