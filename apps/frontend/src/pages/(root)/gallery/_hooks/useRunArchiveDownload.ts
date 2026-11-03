import { useRequest } from 'ahooks';
import { startDownload } from '~/helpers/startDownload';
import { createRunArchiveTicket } from '../_api';
import { toRunArchiveUrl } from '../_helpers/filesPath';

/**
 * ZIP со всеми результатами генерации. Пропуск берётся обычным запросом — с access-токеном и его обновлением,
 * а сам архив браузер качает по ссылке: на гигабайтах он не копится в памяти страницы.
 */
export const useRunArchiveDownload = () => {
  const { run, loading } = useRequest(
    async (setId: string, runId: string) => {
      const { ticket } = await createRunArchiveTicket(setId, runId);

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
