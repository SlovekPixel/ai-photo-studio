import {
  LOGO_PHOTO_MAX_SIZE_MB,
  LOGO_RUN_IDLE_MINUTES,
  LOGO_RUN_MAX_PHOTOS,
} from 'constants/logo-overlay';

const MB = 1024 * 1024;

export const LOGO_MESSAGES = {
  runNotFound: 'Запуск не найден',
  ownerBusy: 'У вас уже идёт добавление логотипа',
  ownerBusyDetails:
    'Завершите или отмените текущий запуск логотипа или SVG. Если вкладку закрыли посреди обработки, ' +
    `запуск освободится сам через ${LOGO_RUN_IDLE_MINUTES} минуты`,
  fileNotFound: 'Фото не найдено',
  fileMissing: 'Файл пропал из хранилища',
  runEmpty: 'В запуске нет фото',
  noFiles: 'Не выбрано ни одного файла',
  runFull: `В одном запуске — не больше ${LOGO_RUN_MAX_PHOTOS} фото`,
  runFullDetails: (count: number, adding: number) =>
    `Уже обработано ${count}, добавляется ещё ${adding}`,
  overlayFailed: 'Не удалось наложить логотип',
  saveFailed: 'Не удалось сохранить фото',
  photoTooLarge: 'Фото слишком большое',
  photoTooLargeDetails: `Каждое фото — не больше ${LOGO_PHOTO_MAX_SIZE_MB} МБ`,
  batchTooLarge: 'Слишком большая часть загрузки',
  batchTooLargeDetails: (files: number, bytes: number) =>
    `За один запрос — не больше ${files} файлов и ${bytes / MB} МБ`,
  lengthRequired: 'Не указан размер запроса',
  lengthRequiredDetails: 'Нужен заголовок Content-Length',
  formFailed: 'Не удалось принять файлы',
} as const;
