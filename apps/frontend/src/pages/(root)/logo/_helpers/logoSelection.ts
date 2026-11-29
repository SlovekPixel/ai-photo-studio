import {
  LOGO_PHOTO_MAX_SIZE_BYTES,
  LOGO_PHOTO_MAX_SIZE_MB,
  LOGO_RUN_MAX_PHOTOS,
} from 'constants/logo-overlay';
import { type PhotoFileSelectionType, toPhotoFileSelection } from '~/helpers/photoFileSelection';

export type LogoSelectionType = PhotoFileSelectionType;

/** По сколько фото отправлять: ход «Обработано N из M» двигается часто, а часть — не больше 50 МБ. */
export const LOGO_BATCH_FILES = 5;

/**
 * Выбранные файлы или содержимое папки вместе с вложенными. Бэкенд проверяет
 * каждый файл ещё раз и по содержимому.
 */
export const toLogoSelection = (selected: File[]): LogoSelectionType =>
  toPhotoFileSelection(selected, LOGO_PHOTO_MAX_SIZE_BYTES, LOGO_PHOTO_MAX_SIZE_MB);

export const describeLogoSelection = ({ files, skipped, nonImages }: LogoSelectionType): string => {
  if (files.length === 0 && skipped.length === 0)
    return 'Среди выбранных файлов нет подходящих изображений (JPG/PNG/WEBP)';

  const notes = [
    nonImages > 0 ? `пропущено не-картинок: ${nonImages}` : null,
    skipped.length > 0 ? `больше ${LOGO_PHOTO_MAX_SIZE_MB} МБ или пустых: ${skipped.length}` : null,
  ].filter(Boolean);

  return `Выбрано фото: ${files.length}${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`;
};

export const logoSelectionError = ({ files }: LogoSelectionType): string | null =>
  files.length > LOGO_RUN_MAX_PHOTOS
    ? `За раз — не больше ${LOGO_RUN_MAX_PHOTOS} фото. Выбрано: ${files.length}`
    : null;

export const toLogoBatches = (files: File[]): File[][] => {
  const batches: File[][] = [];
  for (let start = 0; start < files.length; start += LOGO_BATCH_FILES)
    batches.push(files.slice(start, start + LOGO_BATCH_FILES));

  return batches;
};
