import type { InviteType, UserType } from 'types/users';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';

/** Учётная запись → ответ API. Хэш пароля сюда не попадает. */
export const toUser = ({
  id,
  login,
  description,
  createdAt,
  lastLoginAt,
  disabledAt,
}: AccountType): UserType => ({
  id,
  login,
  description,
  createdAt: createdAt.toISOString(),
  lastLoginAt: lastLoginAt?.toISOString() ?? null,
  disabledAt: disabledAt?.toISOString() ?? null,
});

export const toInvite = ({
  login,
  description,
  createdAt,
  expiresAt,
}: InviteRecordType): InviteType => ({
  login,
  description,
  createdAt: createdAt.toISOString(),
  expiresAt: expiresAt.toISOString(),
});
