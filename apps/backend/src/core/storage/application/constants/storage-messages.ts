export const STORAGE_MESSAGES = {
  notConfigured: 'Хранилище S3 не настроено',
  notConfiguredDetails:
    'Задайте STORAGE_S3_BUCKET, STORAGE_S3_ACCESS_KEY_ID и STORAGE_S3_SECRET_ACCESS_KEY в .env ' +
    'и перезапустите бэкенд. Бакет и S3-ключи сервисного пользователя создаются в панели Selectel',
  accessDenied: 'S3 не принял ключи доступа',
  accessDeniedDetails:
    'Проверьте STORAGE_S3_ACCESS_KEY_ID, STORAGE_S3_SECRET_ACCESS_KEY и роль сервисного пользователя в проекте с бакетом',
  bucketNotFound: 'Бакет S3 не найден',
  bucketNotFoundDetails:
    'Проверьте STORAGE_S3_BUCKET и пул в STORAGE_S3_ENDPOINT и STORAGE_S3_REGION',
  unavailable: 'Хранилище S3 недоступно',
  invalidKey: 'Недопустимый путь в хранилище',
  writeFailed: 'Не удалось сохранить файл в хранилище',
  readFailed: 'Не удалось прочитать файл из хранилища',
  copyFailed: 'Не удалось скопировать файл в хранилище',
  deleteFailed: 'Не удалось удалить файлы из хранилища',
} as const;
