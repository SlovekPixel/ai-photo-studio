/** Корневая «папка» наборов в бакете: ключи фото — upload/<название набора>/<имя файла>. */
const UPLOAD_PREFIX = 'upload';

/**
 * Названия наборов и имена фото сравниваются без учёта регистра: ключи S3 регистр различают,
 * а на Windows, куда фото попадут при скачивании и в результатах генераций, a.jpg и A.JPG — один файл.
 */
export const toNameKey = (name: string): string => name.toLowerCase();

/**
 * «Папка» набора — по названию при создании. Переименование её не меняет, поэтому папка с таким именем
 * может уже принадлежать другому набору: attempt > 1 — следующий свободный вариант, upload/<название>_2…
 */
export const toPhotoSetPrefix = (setName: string, attempt = 1): string =>
  `${UPLOAD_PREFIX}/${setName}${attempt > 1 ? `_${attempt}` : ''}`;

export const toPhotoKey = (setPrefix: string, fileName: string): string =>
  `${setPrefix}/${fileName}`;
