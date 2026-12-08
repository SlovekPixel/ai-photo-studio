import type { LoadFileType } from '~/components/photos/LazyPhoto';
import { getFileBlob } from '../_api';

/**
 * Файл входа или результата без всплывающей ошибки: фото могли удалить вместе с набором —
 * вместо него на месте и так будет подпись.
 */
export const loadFileQuietly: LoadFileType = (path, signal, context) =>
  getFileBlob(path, signal, { ...context, skipErrorToast: true });
