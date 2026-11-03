import { extname } from 'node:path';
import { PHOTO_FILE_NAME_MAX_LENGTH, RESERVED_FILE_NAME_PATTERN } from 'constants/gallery';
import { IMAGE_EXTENSIONS, type ImageMimeType } from 'constants/images';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';

export type PhotoRejectReasonType =
  'empty' | 'unsupported-extension' | 'not-an-image' | 'name-too-long';

export type PhotoFileCheckType =
  | { status: 'accepted'; name: string; mimeType: ImageMimeType }
  | { status: 'rejected'; reason: PhotoRejectReasonType };

// недопустимые в именах файлов Windows и неудобные в ключах S3, плюс управляющие символы
const FORBIDDEN_CHARS = /[<>:"/\\|?*\p{Cc}]/gu;
const TRAILING_DOTS_AND_SPACES = /[. ]+$/;

const rejected = (reason: PhotoRejectReasonType): PhotoFileCheckType => ({
  status: 'rejected',
  reason,
});

/**
 * Имя фото в наборе — как на компьютере пользователя, но такое, что станет именем файла где угодно:
 * при скачивании и в результатах генераций. Точки и пробелы в конце Windows отбрасывает сам — убираем заранее.
 */
export const toStoredPhotoName = (originalName: string): string => {
  const name = originalName
    .normalize('NFC')
    .replace(FORBIDDEN_CHARS, '_')
    .trim()
    .replace(TRAILING_DOTS_AND_SPACES, '');
  const stem = name.slice(0, name.length - extname(name).length);

  // CON.jpg Windows тоже не даст создать
  return RESERVED_FILE_NAME_PATTERN.test(stem) ? `_${name}` : name;
};

/** Фото ли это: расширение из списка и сигнатура PNG, JPEG или WebP в содержимом. */
export const checkPhotoFile = (originalName: string, data: Buffer): PhotoFileCheckType => {
  const name = toStoredPhotoName(originalName);

  if (data.length === 0) return rejected('empty');
  if (!(IMAGE_EXTENSIONS as readonly string[]).includes(extname(name).toLowerCase()))
    return rejected('unsupported-extension');

  const mimeType = detectImageMimeType(data);
  if (!mimeType) return rejected('not-an-image');
  if (name.length > PHOTO_FILE_NAME_MAX_LENGTH) return rejected('name-too-long');

  return { status: 'accepted', name, mimeType };
};
