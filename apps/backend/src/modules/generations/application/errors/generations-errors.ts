import { HttpStatus } from '@nestjs/common';
import {
  COMFY_ERROR_MESSAGES,
  GENERATIONS_MESSAGES,
} from '~/modules/generations/application/constants/generations-messages';
import { MAX_GENERATION_ITEMS } from '~/modules/generations/application/constants/generation-limits';
import {
  ComfyError,
  type ComfyErrorCodeType,
} from '~/modules/generations/domain/errors/comfy.error';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** Ошибка ComfyUI: текст и подсказка — по коду, технические подробности — следом. */
export const createComfyError = (code: ComfyErrorCodeType, technical?: string): ComfyError => {
  const { message, hint } = COMFY_ERROR_MESSAGES[code];
  const details = [hint, technical].filter(Boolean).join('\n');

  return new ComfyError(code, message, details || undefined);
};

/** 503, а не 500: сервис генерации не настроен, приложение исправно. */
export const createApiKeyMissingError = () =>
  new ErrorWithDetails({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: GENERATIONS_MESSAGES.apiKeyMissing,
    details: GENERATIONS_MESSAGES.apiKeyMissingDetails,
  });

export const createOwnerBusyError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: GENERATIONS_MESSAGES.ownerBusy,
    details: GENERATIONS_MESSAGES.ownerBusyDetails,
  });

/** 503: генерацию некуда поставить, пока Redis не ответит. */
export const createQueueUnavailableError = (technical?: string) =>
  new ErrorWithDetails({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: GENERATIONS_MESSAGES.queueUnavailable,
    details: [GENERATIONS_MESSAGES.queueUnavailableDetails, technical].filter(Boolean).join('\n'),
  });

export const createTooManyItemsError = (count: number) =>
  new ErrorWithDetails({
    status: HttpStatus.BAD_REQUEST,
    message: GENERATIONS_MESSAGES.tooManyItems,
    details: GENERATIONS_MESSAGES.tooManyItemsDetails(count, MAX_GENERATION_ITEMS),
  });
