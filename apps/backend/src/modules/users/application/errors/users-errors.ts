import { HttpStatus } from '@nestjs/common';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

export const createUsersLimitError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: USERS_MESSAGES.usersLimitReached,
    details: USERS_MESSAGES.usersLimitDetails,
  });

export const createActiveInviteLimitError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: USERS_MESSAGES.activeInviteExists,
    details: USERS_MESSAGES.activeInviteDetails,
  });
