import { IMAGE_EXTENSIONS } from 'constants/images';
import {
  LOGO_PHOTO_MAX_SIZE_BYTES,
  LOGO_PHOTO_MAX_SIZE_MB,
  LOGO_RUN_MAX_PHOTOS,
} from 'constants/logo-overlay';
import type { RejectedPhotoType } from 'types/gallery';

export interface LogoFolderType {
  /** Фото к обработке — из самой папки и всех вложенных, по пути. */
  files: File[];
  /** Фото, которые не уйдут: пустые и больше 10 МБ, — с причиной. */
  skipped: RejectedPhotoType[];
  /** Сколько файлов — не картинки. */
  nonImages: number;
}

/** По сколько фото отправлять: ход «Обработано N из M» двигается часто, а часть — не больше 50 МБ. */
export const LOGO_BATCH_FILES = 5;

// служебные файлы Windows и macOS: не фото, но и считать их незачем
const SYSTEM_FILE_NAMES: ReadonlySet<string> = new Set(['thumbs.db', 'desktop.ini']);
const PHOTO_EXTENSIONS: ReadonlySet<string> = new Set<string>(IMAGE_EXTENSIONS);

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');

  return dot > 0 ? name.slice(dot).toLowerCase() : '';
};

const pathOf = (file: File) => file.webkitRelativePath || file.name;

/**
 * Файлы из <input webkitdirectory> — как в приложении: все картинки JPG, PNG и WebP папки, вместе
 * с вложенными. Бэкенд проверяет каждый файл ещё раз и по содержимому.
 */
export const toLogoFolder = (selected: File[]): LogoFolderType => {
  const files: File[] = [];
  const skipped: RejectedPhotoType[] = [];
  let nonImages = 0;

  for (const file of selected) {
    const name = file.name;
    if (name.startsWith('.') || SYSTEM_FILE_NAMES.has(name.toLowerCase())) continue;

    if (!PHOTO_EXTENSIONS.has(extensionOf(name))) nonImages++;
    else if (file.size === 0) skipped.push({ name, reason: 'Пустой файл' });
    else if (file.size > LOGO_PHOTO_MAX_SIZE_BYTES)
      skipped.push({ name, reason: `Больше ${LOGO_PHOTO_MAX_SIZE_MB} МБ` });
    else files.push(file);
  }

  // по пути, по кодам символов: подпапки идут подряд
  files.sort((a, b) => (pathOf(a) < pathOf(b) ? -1 : pathOf(a) > pathOf(b) ? 1 : 0));

  return { files, skipped, nonImages };
};

/** Строка под кнопкой выбора папки — как в приложении. */
export const describeLogoFolder = ({ files, skipped, nonImages }: LogoFolderType): string => {
  if (files.length === 0 && skipped.length === 0)
    return 'В папке нет подходящих изображений (JPG/PNG/WEBP)';

  const notes = [
    nonImages > 0 ? `пропущено не-картинок: ${nonImages}` : null,
    skipped.length > 0 ? `больше ${LOGO_PHOTO_MAX_SIZE_MB} МБ или пустых: ${skipped.length}` : null,
  ].filter(Boolean);

  return `Выбрано фото: ${files.length}${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`;
};

/** Почему папку не обработать целиком; null — можно. */
export const logoFolderError = ({ files }: LogoFolderType): string | null =>
  files.length > LOGO_RUN_MAX_PHOTOS
    ? `За раз — не больше ${LOGO_RUN_MAX_PHOTOS} фото, а в папке ${files.length}`
    : null;

export const toLogoBatches = (files: File[]): File[][] => {
  const batches: File[][] = [];
  for (let start = 0; start < files.length; start += LOGO_BATCH_FILES)
    batches.push(files.slice(start, start + LOGO_BATCH_FILES));

  return batches;
};
