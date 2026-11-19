import { useRequest } from 'ahooks';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import { PREFIX_URL } from '~/apiInstance';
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

/**
 * ZIP с результатами генерации — всеми или выбранными. Пропуск берётся обычным запросом — с access-токеном
 * и его обновлением, а сам архив браузер качает по ссылке: на гигабайтах он не копится в памяти страницы.
 */
export const useRunArchiveDownload = (createTicket: CreateArchiveTicketType) => {
  const { run, loading } = useRequest(
    async (setId: string, runId: string, fileIds?: string[]) => {
      const { ticket } = await createTicket(setId, runId, fileIds);

      startDownload(toRunArchiveUrl(setId, runId, ticket));
    },
    {
      manual: true,
      // текст ошибки уже показан глобальным toast из apiInstance
      onError: () => undefined,
    },
  );

  return { download: run, downloading: loading };
};
