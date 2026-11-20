import {
  PHOTO_FILE_NAME_MAX_LENGTH,
  PHOTO_MAX_SIZE_MB,
  PHOTO_SET_MAX_PHOTOS,
  PHOTO_STORAGE_LIMIT_GB,
  PHOTO_UPLOAD_BATCH_MAX_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_FILES,
} from 'constants/gallery';
import type { PhotoRejectReasonType } from '~/modules/gallery/domain/rules/photo-file.rule';

const MB = 1024 * 1024;
const GB = 1024 * MB;

const formatBytes = (bytes: number) =>
  bytes >= GB
    ? `${(bytes / GB).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ГБ`
    : `${(bytes / MB).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`;

export const GALLERY_MESSAGES = {
  setNotFound: 'Набор не найден',
  photoNotFound: 'Фото не найдено',
  photoFileMissing: 'Файл фото пропал из хранилища',
  nameTaken: 'В этой папке уже есть набор с таким названием',
  nameTakenDetails: 'Названия сравниваются без учёта регистра',
  notManager: 'Менять галерею может только администратор',
  categoryNotFound: 'Подкатегория не найдена',
  categoryNameTaken: 'Подкатегория с таким названием уже есть',
  categoryNotEmpty: 'В подкатегории есть наборы',
  categoryNotEmptyDetails: 'Сначала удалите её артикулы и папки контента WB',
  noFiles: 'Не выбрано ни одного файла',
  setFull: `В наборе может быть не больше ${PHOTO_SET_MAX_PHOTOS} фото`,
  setFullDetails: (count: number, adding: number) =>
    `Сейчас в наборе ${count}, добавляется ещё ${adding}`,
  storageFull: 'Не хватает места для фото',
  storageFullDetails: (usedBytes: number, addingBytes: number) =>
    `На все наборы вместе — ${PHOTO_STORAGE_LIMIT_GB} ГБ, занято ${formatBytes(usedBytes)}, ` +
    `а загружается ещё ${formatBytes(addingBytes)}. Удалите ненужные наборы`,

  // multipart-запрос с частью папки
  batchTooLarge: 'Слишком большая часть загрузки',
  batchTooLargeDetails:
    `За один запрос — не больше ${PHOTO_UPLOAD_BATCH_MAX_FILES} файлов ` +
    `и ${PHOTO_UPLOAD_BATCH_MAX_BYTES / MB} МБ`,
  lengthRequired: 'Не указан размер запроса',
  lengthRequiredDetails: 'Нужен заголовок Content-Length',
  photoTooLarge: 'Фото слишком большое',
  photoTooLargeDetails: `Каждое фото — не больше ${PHOTO_MAX_SIZE_MB} МБ`,
  formFailed: 'Не удалось принять файлы',

  // результаты генераций
  runNotFound: 'Генерация не найдена в наборе',
  notRunManager: 'Удалять результаты генерации может её автор или администратор',
  resultFileNotFound: 'Результат не найден',
  runEmpty: 'В этой генерации нет результатов',
  pickedResultsGone: 'Выбранных результатов уже нет',
  pickedResultsGoneDetails: 'Их удалили, пока ссылка на архив шла до браузера',
  archiveTicketInvalid: 'Ссылка на скачивание недействительна',
  archiveTicketInvalidDetails: 'Она одноразовая и живёт минуту — запросите архив ещё раз',
  resultsSetGone: 'Набор для результатов удалён',
  resultsSetGoneDetails: 'Пока шла генерация, набор удалили — сохранять результат некуда',
  resultNotImage: 'ComfyUI вернул не изображение',
  resultBadName: 'Недопустимое имя результата',
  resultNameTaken: 'В папке генерации уже есть результат с таким именем',
  resultsStorageFull: 'Не хватает места для результата',
  inputsStorageFull: 'Не хватает места для изображений из формы',
  resultsStorageFullDetails: `На фото и результаты всех наборов — ${PHOTO_STORAGE_LIMIT_GB} ГБ. Удалите ненужные наборы`,
} as const;

export type PhotoRejectMessageKeyType = PhotoRejectReasonType | 'duplicate' | 'save-failed';

/** Почему файл не попал в набор — текст для списка непринятых файлов. */
export const PHOTO_REJECT_MESSAGES: Record<PhotoRejectMessageKeyType, string> = {
  empty: 'Пустой файл',
  'unsupported-extension': 'Расширение не .png, .jpg, .jpeg или .webp',
  'not-an-image': 'Файл не похож на изображение PNG, JPEG или WebP',
  'name-too-long': `Имя файла длиннее ${PHOTO_FILE_NAME_MAX_LENGTH} символов`,
  duplicate: 'В наборе уже есть файл с таким именем',
  'save-failed': 'Не удалось сохранить файл',
};
