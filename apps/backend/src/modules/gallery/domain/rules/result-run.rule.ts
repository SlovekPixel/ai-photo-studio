import { GENERATION_RESULTS_FOLDER } from 'constants/generations';
import { toStoredPhotoName } from '~/modules/gallery/domain/rules/photo-file.rule';

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Папка генерации в results/ набора — сценарий и время начала: по ней видно, что и когда генерировали.
 * attempt > 1 — та же секунда уже занята другой генерацией этого набора.
 */
export const toResultRunFolder = (workflow: string, startedAt: Date, attempt = 1): string => {
  const date = `${startedAt.getFullYear()}-${pad(startedAt.getMonth() + 1)}-${pad(startedAt.getDate())}`;
  const time = `${pad(startedAt.getHours())}-${pad(startedAt.getMinutes())}-${pad(startedAt.getSeconds())}`;

  return `${workflow}_${date}_${time}${attempt > 1 ? `_${attempt}` : ''}`;
};

/** Рядом с фото набора: upload/<набор>/results/<папка генерации>. */
export const toResultRunPrefix = (setPrefix: string, folder: string): string =>
  `${setPrefix}/${GENERATION_RESULTS_FOLDER}/${folder}`;

/**
 * Имя архива с результатами — название генерации; у генераций без названия — набор и папка генерации.
 * Название — свободный текст, поэтому в имя файла оно идёт очищенным, как и имена фото.
 */
export const toResultRunArchiveName = (
  runName: string | null,
  setName: string,
  folder: string,
): string => `${toResultRunLabel(runName, setName, folder)}.zip`;

/** Имя архива из результатов нескольких генераций. */
export const RESULTS_ARCHIVE_NAME = 'Результаты генераций.zip';

/**
 * Папка генерации в архиве из разных генераций — по её названию; у старых, без названия, — набор и папка.
 * Как и имя архива, очищена до допустимого имени файла.
 */
export const toResultRunLabel = (runName: string | null, setName: string, folder: string): string =>
  (runName && toStoredPhotoName(runName)) || toStoredPhotoName(`${setName}_${folder}`);

/**
 * Путь результата внутри папки генерации — каждая часть годится в имя файла.
 * null — после очистки от пути ничего не осталось.
 */
export const toResultFileName = (name: string): string | null => {
  const segments = name.split('/').map(toStoredPhotoName);

  return segments.every(Boolean) ? segments.join('/') : null;
};
