/** Корень выгрузок на Яндекс Диске компании. */
export const YANDEX_DISK_ROOT_FOLDER = 'ai_photo_studio';

/** Выбранных фото в одной выгрузке — не больше, чем в архиве. */
export const DISK_UPLOAD_MAX_PICKED_FILES = 10_000;

/** queued — ждёт своей очереди, running — выгружается, done — закончилась, failed — прервана ошибкой. */
export const DISK_UPLOAD_STATUSES = ['queued', 'running', 'done', 'failed'] as const;

export type DiskUploadStatusName = (typeof DISK_UPLOAD_STATUSES)[number];
