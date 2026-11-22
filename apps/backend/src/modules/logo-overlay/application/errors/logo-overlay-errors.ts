import { HttpStatus } from '@nestjs/common';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** У пользователя уже идёт запуск — второй не начнётся, пока первый не закончится. */
export const createOwnerBusyError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: LOGO_MESSAGES.ownerBusy,
    details: LOGO_MESSAGES.ownerBusyDetails,
  });
