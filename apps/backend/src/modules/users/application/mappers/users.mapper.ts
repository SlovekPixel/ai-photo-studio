import type { InviteType, UserType } from 'types/users';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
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
  isAdmin: false,
  createdAt: createdAt.toISOString(),
  lastLoginAt: lastLoginAt?.toISOString() ?? null,
  disabledAt: disabledAt?.toISOString() ?? null,
});

/**
 * Администратор — строкой в списке пользователей. Он живёт в env, а не в БД: ID — его ник (как и в сессии),
 * даты создания нет, а входы видно только в журнале.
 */
export const toAdminUser = (login: string): UserType => ({
  id: login,
  login,
  description: USERS_MESSAGES.adminDescription,
  isAdmin: true,
  createdAt: null,
  lastLoginAt: null,
  disabledAt: null,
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
