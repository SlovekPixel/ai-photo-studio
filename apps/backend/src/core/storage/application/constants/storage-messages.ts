export const STORAGE_MESSAGES = {
  notConfigured: 'Хранилище S3 не настроено',
  notConfiguredDetails: 'Попросите администратора подключить бакет в разделе «Настройки»',
  accessDenied: 'S3 не принял ключи доступа',
  accessDeniedDetails: 'Проверьте ключи доступа S3 и разрешения на бакет',
  bucketNotFound: 'Бакет S3 не найден',
  bucketNotFoundDetails: 'Проверьте имя бакета, адрес S3 API и регион',
  unavailable: 'Хранилище S3 недоступно',
  invalidKey: 'Недопустимый путь в хранилище',
  writeFailed: 'Не удалось сохранить файл в хранилище',
  readFailed: 'Не удалось прочитать файл из хранилища',
  copyFailed: 'Не удалось скопировать файл в хранилище',
  deleteFailed: 'Не удалось удалить файлы из хранилища',
} as const;
