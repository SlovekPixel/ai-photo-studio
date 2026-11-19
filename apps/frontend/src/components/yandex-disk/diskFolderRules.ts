import type { FormRule } from 'antd';
import { RESERVED_FILE_NAME_PATTERN } from 'constants/gallery';
import { DISK_FOLDER_NAME_MAX_LENGTH, DISK_FOLDER_NAME_PATTERN } from 'constants/yandex-disk';

// Те же правила и тексты, что у бэкенда (packages/types/yandex-disk): ошибку видно до отправки,
// а бэкенд всё равно перепроверяет.
export const DISK_FOLDER_RULES: FormRule[] = [
  { required: true, whitespace: true, message: 'Введите название папки' },
  {
    validator: async (_, value: string | undefined) => {
      const name = value?.trim().normalize('NFC');
      if (!name) return;

      if (name.length > DISK_FOLDER_NAME_MAX_LENGTH)
        throw new Error(`Название — не длиннее ${DISK_FOLDER_NAME_MAX_LENGTH} символов`);
      if (!DISK_FOLDER_NAME_PATTERN.test(name))
        throw new Error('Без символов \\ / : * ? " < > | и без точки в конце');
      if (RESERVED_FILE_NAME_PATTERN.test(name))
        throw new Error('Это имя зарезервировано системой');
    },
  },
];
