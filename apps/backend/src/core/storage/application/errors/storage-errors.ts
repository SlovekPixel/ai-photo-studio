import { HttpStatus } from '@nestjs/common';
import { STORAGE_MESSAGES } from '~/core/storage/application/constants/storage-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** 503, а не 500: хранилище не настроено, приложение исправно. */
export const createStorageNotConfiguredError = () =>
  new ErrorWithDetails({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: STORAGE_MESSAGES.notConfigured,
    details: STORAGE_MESSAGES.notConfiguredDetails,
  });
