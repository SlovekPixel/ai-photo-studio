import { HttpStatus } from '@nestjs/common';
import { AUTH_MESSAGES } from '~/core/auth/application/constants/auth-messages';
import type { IpFailureResultType } from '~/core/auth/application/services/ip-block.service';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const MINUTE_MS = 60_000;

export const createIpBlockedError = (blockedUntil: Date) =>
  new ErrorWithDetails({
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: AUTH_MESSAGES.ipBlocked,
    details: `Попробуйте через ${Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / MINUTE_MS))} мин.`,
  });

/** 401 со счётчиком попыток, а на последней попытке — сразу 429 о блокировке. */
export const createAuthFailureError = (
  message: string,
  { failures, maxFailures, blockedUntil }: IpFailureResultType,
) =>
  blockedUntil
    ? createIpBlockedError(blockedUntil)
    : new ErrorWithDetails({
        status: HttpStatus.UNAUTHORIZED,
        message,
        details: `Неудачная попытка ${failures} из ${maxFailures}`,
      });
