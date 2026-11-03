import {
  PHOTO_MAX_SIZE_BYTES,
  PHOTO_MAX_SIZE_MB,
  PHOTO_UPLOAD_BATCH_MAX_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_FILES,
} from 'constants/gallery';
import { IMAGE_EXTENSIONS } from 'constants/images';

export interface SkippedFileType {
  name: string;
  reason: string;
}

export interface FolderSelectionType {
  /** Имя выбранной папки — подсказка для названия набора. */
  folderName: string;
  /** Фото к загрузке — по имени. */
  files: File[];
  totalBytes: number;
  /** Файлы из самой папки, которые не загрузятся, — с причиной. */
  skipped: SkippedFileType[];
  /** Сколько файлов лежит во вложенных папках: они не загружаются. */
  nestedCount: number;
}

// служебные файлы Windows и macOS: не фото, но и сообщать о них незачем
const SYSTEM_FILE_NAMES: ReadonlySet<string> = new Set(['thumbs.db', 'desktop.ini']);
const PHOTO_EXTENSIONS: ReadonlySet<string> = new Set<string>(IMAGE_EXTENSIONS);

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');

  return dot > 0 ? name.slice(dot).toLowerCase() : '';
};

const isSystemFile = (name: string) =>
  name.startsWith('.') || SYSTEM_FILE_NAMES.has(name.toLowerCase());

const byName = (a: File, b: File) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/**
 * Файлы из <input webkitdirectory>: фото только из самой папки — как в генерациях, без вложенных.
 * Бэкенд проверяет каждый файл ещё раз и по содержимому; здесь — чтобы не гнать по сети заведомо лишнее.
 */
export const toFolderSelection = (selected: File[]): FolderSelectionType => {
  const files: File[] = [];
  const skipped: SkippedFileType[] = [];
  let folderName = '';
  let nestedCount = 0;

  for (const file of selected) {
    // «папка/подпапка/файл»; без пути файл считается лежащим в самой папке
    const parts = file.webkitRelativePath ? file.webkitRelativePath.split('/') : [file.name];
    if (!folderName && parts.length > 1) folderName = parts[0]!;

    if (parts.length > 2) nestedCount++;
    else if (isSystemFile(file.name)) continue;
    else if (!PHOTO_EXTENSIONS.has(extensionOf(file.name)))
      skipped.push({ name: file.name, reason: 'не PNG, JPEG или WebP' });
    else if (file.size === 0) skipped.push({ name: file.name, reason: 'пустой файл' });
    else if (file.size > PHOTO_MAX_SIZE_BYTES)
      skipped.push({ name: file.name, reason: `больше ${PHOTO_MAX_SIZE_MB} МБ` });
    else files.push(file);
  }

  return {
    folderName,
    // по кодам символов — в том же порядке фото покажет и бэкенд
    files: files.sort(byName),
    totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    skipped,
    nestedCount,
  };
};

/** Части загрузки: не больше 20 файлов и 64 МБ в каждой, как принимает бэкенд. */
export const toUploadBatches = (files: File[]): File[][] => {
  const batches: File[][] = [];
  let batch: File[] = [];
  let batchBytes = 0;

  for (const file of files) {
    if (
      batch.length > 0 &&
      (batch.length >= PHOTO_UPLOAD_BATCH_MAX_FILES ||
        batchBytes + file.size > PHOTO_UPLOAD_BATCH_MAX_BYTES)
    ) {
      batches.push(batch);
      batch = [];
      batchBytes = 0;
    }

    batch.push(file);
    batchBytes += file.size;
  }

  if (batch.length > 0) batches.push(batch);

  return batches;
};
