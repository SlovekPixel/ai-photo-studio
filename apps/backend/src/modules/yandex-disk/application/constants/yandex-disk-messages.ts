import type { DiskErrorCodeType } from '~/modules/yandex-disk/domain/errors/disk.error';

const TOKEN_HINT = 'Как его получить — в подсказке у поля токена в «Настройках»';

export const YANDEX_DISK_MESSAGES = {
  tokenRejectedDetails: 'Токен не сохранён',
  tokenCheckFailedDetails: 'Токен не сохранён — попробуйте ещё раз позже',
  ownerBusy: 'У вас уже идёт выгрузка на Яндекс Диск',
  ownerBusyDetails: 'Дождитесь её окончания — ход виден в уведомлении в углу экрана',
  interruptedByRestart: 'Выгрузка прервана перезапуском сервера',
  interruptedByRestartDetails:
    'Что успело выгрузиться, уже на Диске. Выгрузите остальное ещё раз — повторы лягут рядом с номером',
  resultNotFound: 'Результат не найден',
  resultsDeleted: (count: number) => `Результаты удалили до выгрузки: ${count} шт.`,
  storageFileMissing: 'Файл пропал из хранилища',
} as const;

/** Текст ошибки Яндекс Диска для пользователя и подсказка, что делать. */
export const DISK_ERROR_MESSAGES: Record<DiskErrorCodeType, { message: string; hint?: string }> = {
  'token-missing': {
    message: 'Яндекс Диск не подключён',
    hint: 'Выгрузка недоступна, пока администратор не задаст токен в «Настройках»',
  },
  'token-invalid': {
    message: 'Яндекс Диск не принял токен',
    hint: `Токен неверный, отозван или истёк — администратор может заменить его в «Настройках». ${TOKEN_HINT}`,
  },
  forbidden: {
    message: 'Яндекс Диск запретил запись',
    hint:
      'У токена нет прав «Чтение всего Диска» и «Запись в любом месте на Диске» ' +
      '(cloud_api:disk.read, cloud_api:disk.write) — выпустите токен с ними',
  },
  'storage-full': {
    message: 'На Яндекс Диске закончилось место',
    hint: 'Освободите место на Диске или увеличьте его объём',
  },
  'file-too-large': { message: 'Файл больше, чем принимает Яндекс Диск' },
  'rate-limited': {
    message: 'Яндекс Диск просит подождать',
    hint: 'Слишком много запросов — попробуйте позже',
  },
  unavailable: {
    message: 'Яндекс Диск недоступен',
    hint: 'Сервис не отвечает — попробуйте позже',
  },
  'request-failed': { message: 'Яндекс Диск ответил ошибкой' },
};
