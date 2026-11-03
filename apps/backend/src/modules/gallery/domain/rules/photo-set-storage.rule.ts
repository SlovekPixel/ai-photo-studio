/** Корневая «папка» наборов в бакете: ключи фото — upload/<название набора>/<имя файла>. */
const UPLOAD_PREFIX = 'upload';

/**
 * Названия наборов и имена фото сравниваются без учёта регистра: ключи S3 регистр различают,
 * а на Windows, куда фото попадут при скачивании и в результатах генераций, a.jpg и A.JPG — один файл.
 */
export const toNameKey = (name: string): string => name.toLowerCase();

export const toPhotoSetPrefix = (setName: string): string => `${UPLOAD_PREFIX}/${setName}`;

export const toPhotoKey = (setPrefix: string, fileName: string): string =>
  `${setPrefix}/${fileName}`;
