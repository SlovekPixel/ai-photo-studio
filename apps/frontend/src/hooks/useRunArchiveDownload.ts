import { useRequest } from 'ahooks';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import { PREFIX_URL } from '~/apiInstance';
import {
  type DownloadablePhotoType,
  downloadSelectedPhotos,
  type LoadDownloadPhotoType,
} from '~/helpers/downloadSelectedPhotos';
import { startDownload } from '~/helpers/startDownload';

/** Пропуск на архив: fileIds — только эти результаты, без них — все. */
export type CreateArchiveTicketType = (
  setId: string,
  runId: string,
  fileIds?: string[],
) => Promise<ResultRunArchiveTicketType>;

/**
 * Ссылка на ZIP с результатами генерации. Браузер качает по ней сам, без access-токена —
 * доступ даёт одноразовый пропуск.
 */
export const toRunArchiveUrl = (setId: string, runId: string, ticket: string): string =>
  `${PREFIX_URL}/photo-sets/${setId}/runs/${runId}/archive?ticket=${encodeURIComponent(ticket)}`;

/** Ссылка на ZIP выбранных результатов разных генераций — по одноразовому пропуску. */
export const toResultsArchiveUrl = (ticket: string): string =>
  `${PREFIX_URL}/results/archive?ticket=${encodeURIComponent(ticket)}`;

/** Выбранные результаты из одной или нескольких генераций. */
export const useResultsArchiveDownload = (
  createTicket: (fileIds: string[]) => Promise<ResultRunArchiveTicketType>,
  loadFile: LoadDownloadPhotoType,
) => {
  const { run, loading } = useRequest(
    (photos: DownloadablePhotoType[]) =>
      downloadSelectedPhotos(photos, loadFile, async (fileIds) => {
        startDownload(toResultsArchiveUrl((await createTicket(fileIds)).ticket));
      }),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  return { download: run, downloading: loading };
};

/**
 * ZIP с результатами генерации — всеми или выбранными. Пропуск берётся обычным запросом — с access-токеном
 * и его обновлением, а сам архив браузер качает по ссылке: на гигабайтах он не копится в памяти страницы.
 */
export const useRunArchiveDownload = (
  createTicket: CreateArchiveTicketType,
  loadFile: LoadDownloadPhotoType,
) => {
  const { run, loading } = useRequest(
    async (setId: string, runId: string, photos?: DownloadablePhotoType[]) => {
      const downloadArchive = async (fileIds?: string[]) => {
        const { ticket } = await createTicket(setId, runId, fileIds);
        startDownload(toRunArchiveUrl(setId, runId, ticket));
      };

      if (photos) await downloadSelectedPhotos(photos, loadFile, downloadArchive);
      else await downloadArchive();
    },
    {
      manual: true,
      // текст ошибки уже показан глобальным toast из apiInstance
      onError: () => undefined,
    },
  );

  return { download: run, downloading: loading };
};
