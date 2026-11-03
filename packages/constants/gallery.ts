/**
 * Название набора — оно же «папка» его фото в бакете (upload/<название>/), поэтому без точек и слэшей:
 * буквы любого алфавита, цифры, пробел, дефис и подчёркивание; начинается с буквы или цифры,
 * не кончается пробелом. Сравниваются названия без учёта регистра.
 */
export const PHOTO_SET_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} _-]*[\p{L}\p{N}_-])?$/u;
export const PHOTO_SET_NAME_MAX_LENGTH = 64;
/** Имена устройств Windows: файл или папку с таким именем там не создать — ни при скачивании, ни в генерациях. */
export const RESERVED_FILE_NAME_PATTERN = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export const PHOTO_MAX_SIZE_MB = 30;
export const PHOTO_MAX_SIZE_BYTES = PHOTO_MAX_SIZE_MB * 1024 * 1024;
/**
 * Сколько всего может лежать в хранилище: фото всех наборов и файлы генераций —
 * результаты и изображения из форм запуска. Шкала в шапке показывает, сколько из этого занято.
 */
export const PHOTO_STORAGE_LIMIT_GB = 40;
export const PHOTO_STORAGE_LIMIT_BYTES = PHOTO_STORAGE_LIMIT_GB * 1024 * 1024 * 1024;
/** Защита от папки с тысячами мелких файлов: столько фото в одном наборе, не больше. */
export const PHOTO_SET_MAX_PHOTOS = 5000;
export const PHOTO_FILE_NAME_MAX_LENGTH = 200;

/**
 * Папка уходит частями: в одном запросе — не больше стольких файлов и байт.
 * Часть держится в памяти бэкенда, пока проверяется, поэтому она небольшая; одно фото влезает всегда.
 */
export const PHOTO_UPLOAD_BATCH_MAX_FILES = 20;
export const PHOTO_UPLOAD_BATCH_MAX_BYTES = 64 * 1024 * 1024;

/**
 * Фото другого набора копируются частями по столько: объекты копирует само хранилище,
 * и часть короткая, — так видно ход, а отмена не ждёт сотни копий.
 */
export const PHOTO_COPY_BATCH_MAX_FILES = 50;
