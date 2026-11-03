import { PREFIX_URL } from '~/apiInstance';

/** Откуда листать: фото набора или результаты одной его генерации. */
export const toFilesPath = (setId: string, runId: string | null): string =>
  runId ? `photo-sets/${setId}/runs/${runId}/files` : `photo-sets/${setId}/photos`;

/**
 * Ссылка на ZIP с результатами генерации. Браузер качает по ней сам, без access-токена —
 * доступ даёт одноразовый пропуск из createRunArchiveTicket.
 */
export const toRunArchiveUrl = (setId: string, runId: string, ticket: string): string =>
  `${PREFIX_URL}/photo-sets/${setId}/runs/${runId}/archive?ticket=${encodeURIComponent(ticket)}`;
