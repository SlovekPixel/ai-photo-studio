const HOUR_MS = 60 * 60 * 1000;

/**
 * Сколько выгрузок идёт одновременно на весь сайт; остальные ждут в очереди. У пользователя своя выгрузка
 * в очереди или в работе — одна (StartDiskUploadUseCase).
 */
export const MAX_ACTIVE_UPLOADS = 1;
/** Сколько фото одной выгрузки уходит на Диск одновременно. */
export const FILES_CONCURRENCY = 4;
/** Паузы перед повторами после сбоя, который проходит сам: Диск не ответил, попросил подождать. */
export const RETRY_DELAYS_MS: readonly number[] = [2_000, 5_000];
/** Сколько раз искать свободное имя, если его заняли, пока шла выгрузка (другая выгрузка в ту же папку). */
export const MAX_NAME_ATTEMPTS = 20;
/** Сколько неудач запоминается с причиной; всего их — в счётчике. */
export const MAX_FAILURES_KEPT = 20;
/** Сайт показывает выгрузки за последние сутки. */
export const UPLOADS_LIST_PERIOD_MS = 24 * HOUR_MS;
export const UPLOADS_LIST_LIMIT = 20;
/** Закончившиеся выгрузки хранятся неделю — потом их записи удаляются. */
export const UPLOADS_RETENTION_MS = 7 * 24 * HOUR_MS;
