/**
 * Разделы галереи — две главные папки. Подкатегории (поло, джинсы…) у них общие:
 * в фото товара в подкатегории лежат артикулы, в контенте WB — папки «Воронки» и «Обложки».
 */
export const GALLERY_SECTIONS = ['product', 'wb'] as const;

export type GallerySectionName = (typeof GALLERY_SECTIONS)[number];

export const GALLERY_SECTION_TITLES: Record<GallerySectionName, string> = {
  product: 'Исходные фото товара',
  wb: 'Исходный контент для WB',
};

/** Папки подкатегории в контенте WB — есть у каждой подкатегории сами. */
export const WB_FOLDERS = ['funnels', 'covers'] as const;

export type WbFolderName = (typeof WB_FOLDERS)[number];

export const WB_FOLDER_TITLES: Record<WbFolderName, string> = {
  funnels: 'Воронки',
  covers: 'Обложки',
};

/**
 * Название набора (артикула или папки WB) и подкатегории — оно же папка в бакете, поэтому без точек
 * и слэшей: буквы любого алфавита, цифры, пробел, дефис и подчёркивание; начинается с буквы или цифры,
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

/** Внутренняя категория исходников и результатов апскейла. */
export const UPSCALE_UPLOAD_CATEGORY_ID = '3db5d5fd-ed6b-45ec-a8c3-6f41ef644c54';

export const CREATIVE_FUNNEL_RESULTS_CATEGORY_ID = '89186a1b-6926-4ee0-946e-aa0f508966a5';
export const CREATIVE_FUNNEL_RESULTS_SET_ID = '6d9096b2-9602-4622-8712-fdfca44ac0cc';

/**
 * Папка уходит частями: в одном запросе — не больше стольких файлов и байт.
 * Часть держится в памяти бэкенда, пока проверяется, поэтому она небольшая; одно фото влезает всегда.
 */
export const PHOTO_UPLOAD_BATCH_MAX_FILES = 20;
export const PHOTO_UPLOAD_BATCH_MAX_BYTES = 64 * 1024 * 1024;

/** Отобранные фото удаляются частями по столько: каждое — отдельный объект в хранилище. */
export const PHOTO_DELETE_BATCH_MAX_FILES = 100;

/** Выбранных результатов в одном архиве — не больше, чем задач в генерации. */
export const RESULT_ARCHIVE_MAX_PICKED_FILES = 10_000;
