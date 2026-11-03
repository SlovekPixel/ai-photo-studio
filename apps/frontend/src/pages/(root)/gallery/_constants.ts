import type { FormRule } from 'antd';
import {
  PHOTO_SET_MAX_PHOTOS,
  PHOTO_SET_NAME_MAX_LENGTH,
  PHOTO_SET_NAME_PATTERN,
  RESERVED_FILE_NAME_PATTERN,
} from 'constants/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import type { FolderSelectionType } from './_helpers/folderSelection';

export const DATE_FORMAT = 'DD.MM.YYYY';

// Те же правила и тексты, что у бэкенда (packages/types/gallery): ошибку видно до отправки,
// а бэкенд всё равно перепроверяет.
export const SET_NAME_RULES: FormRule[] = [
  { required: true, whitespace: true, message: 'Введите название набора' },
  {
    validator: async (_, value: string | undefined) => {
      const name = value?.trim().normalize('NFC');
      if (!name) return;

      if (name.length > PHOTO_SET_NAME_MAX_LENGTH)
        throw new Error(`Название — не длиннее ${PHOTO_SET_NAME_MAX_LENGTH} символов`);
      if (!PHOTO_SET_NAME_PATTERN.test(name))
        throw new Error(
          'Название — буквы, цифры, пробел, дефис и подчёркивание; в начале буква или цифра',
        );
      if (RESERVED_FILE_NAME_PATTERN.test(name))
        throw new Error('Это имя зарезервировано системой');
    },
  },
];

/** Папка: в ней есть фото, и они влезают в свободное место. Окончательно места проверяет бэкенд. */
export const folderRules = (freeBytes: number): FormRule[] => [
  { required: true, message: 'Выберите папку с фото' },
  {
    validator: async (_, folder: FolderSelectionType | undefined) => {
      if (!folder) return;

      if (folder.files.length === 0) throw new Error('В папке нет фото PNG, JPEG или WebP');
      if (folder.files.length > PHOTO_SET_MAX_PHOTOS)
        throw new Error(`В наборе может быть не больше ${PHOTO_SET_MAX_PHOTOS} фото`);
      if (folder.totalBytes > freeBytes)
        throw new Error(
          `Не хватает места: фото занимают ${formatBytes(folder.totalBytes)}, ` +
            `а свободно ${formatBytes(Math.max(freeBytes, 0))}`,
        );
    },
  },
];
