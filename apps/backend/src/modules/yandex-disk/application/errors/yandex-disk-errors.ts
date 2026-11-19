import { HttpException, HttpStatus } from '@nestjs/common';
import {
  DISK_ERROR_MESSAGES,
  YANDEX_DISK_MESSAGES,
} from '~/modules/yandex-disk/application/constants/yandex-disk-messages';
import { DiskError, type DiskErrorCodeType } from '~/modules/yandex-disk/domain/errors/disk.error';
import type { DiskUploadErrorRecordType } from '~/modules/yandex-disk/domain/types/disk-upload.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { describeError } from '~/shared/utils/network-error';

/** Ошибка Яндекс Диска: текст и подсказка — по коду, технические подробности — следом. */
export const createDiskError = (code: DiskErrorCodeType, technical?: string): DiskError => {
  const { message, hint } = DISK_ERROR_MESSAGES[code];
  const details = [hint, technical].filter(Boolean).join('\n');

  return new DiskError(code, message, details || undefined);
};

/**
 * Чем отвечает API, если Диск отказал прямо на запросе. Не 401 и не 403: фронт принял бы их за свою сессию.
 * Нет токена или он не принят — 503: приложение исправно, не настроен Диск.
 */
const DISK_ERROR_STATUSES: Record<DiskErrorCodeType, HttpStatus> = {
  'token-missing': HttpStatus.SERVICE_UNAVAILABLE,
  'token-invalid': HttpStatus.SERVICE_UNAVAILABLE,
  forbidden: HttpStatus.SERVICE_UNAVAILABLE,
  'storage-full': HttpStatus.INSUFFICIENT_STORAGE,
  'file-too-large': HttpStatus.PAYLOAD_TOO_LARGE,
  'rate-limited': HttpStatus.SERVICE_UNAVAILABLE,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
  'request-failed': HttpStatus.BAD_GATEWAY,
};

export const toDiskHttpError = (error: DiskError): ErrorWithDetails =>
  new ErrorWithDetails({
    status: DISK_ERROR_STATUSES[error.code],
    message: error.message,
    details: error.details,
  });

/** 409: у пользователя одна выгрузка за раз — чтобы не перегружать сервер и Диск. */
export const createOwnerBusyError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: YANDEX_DISK_MESSAGES.ownerBusy,
    details: YANDEX_DISK_MESSAGES.ownerBusyDetails,
  });

/** Почему выгрузка прервана — из любой ошибки: Диска, галереи (генерацию удалили) или непредвиденной. */
export const toDiskUploadError = (error: unknown): DiskUploadErrorRecordType => {
  if (error instanceof DiskError || error instanceof ErrorWithDetails)
    return error.details
      ? { message: error.message, details: error.details }
      : { message: error.message };
  if (error instanceof HttpException) return { message: error.message };

  return { message: 'Выгрузка прервана непредвиденной ошибкой', details: describeError(error) };
};
