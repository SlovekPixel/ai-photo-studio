/** Сколько живёт пропуск на скачивание архива: фронт идёт по ссылке сразу, как его получил. */
export const ARCHIVE_TICKET_TTL_MS = 60_000;

/** 256 бит случайности: пропуск не подобрать за время его жизни. */
export const ARCHIVE_TICKET_BYTES = 32;

export const ZIP_MIME_TYPE = 'application/zip';
