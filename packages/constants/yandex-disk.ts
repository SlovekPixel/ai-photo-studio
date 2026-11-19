/** Общая папка сайта в корне Яндекс Диска: выгрузки ложатся в ai_photo_studio/<папка, названная на сайте>. */
export const YANDEX_DISK_ROOT_FOLDER = 'ai_photo_studio';

/**
 * Папка выгрузки — одна, без подпапок: без слэшей и символов, недопустимых в именах Windows
 * (Диск синхронизируется на компьютеры), и без точки в конце — Windows её отбрасывает.
 */
export const DISK_FOLDER_NAME_PATTERN = /^[^\\/:*?"<>|\p{Cc}]*[^\\/:*?"<>|\p{Cc}. ]$/u;
export const DISK_FOLDER_NAME_MAX_LENGTH = 100;

/** Выбранных фото в одной выгрузке — не больше, чем в архиве. */
export const DISK_UPLOAD_MAX_PICKED_FILES = 10_000;

/** queued — ждёт своей очереди, running — выгружается, done — закончилась, failed — прервана ошибкой. */
export const DISK_UPLOAD_STATUSES = ['queued', 'running', 'done', 'failed'] as const;

export type DiskUploadStatusName = (typeof DISK_UPLOAD_STATUSES)[number];
