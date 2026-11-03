/**
 * Учётная запись пользователя. Администратора здесь нет — он живёт в env (ADMIN_LOGIN).
 * Хэш пароля не покидает бэкенд: наружу отдаётся UserType без него.
 */
export interface AccountType {
  id: string;
  login: string;
  description: string;
  passwordHash: string;
  createdAt: Date;
  lastLoginAt: Date | null;
  /** Когда заблокирован администратором; null — активен. */
  disabledAt: Date | null;
}

export type NewAccountType = Pick<AccountType, 'login' | 'description' | 'passwordHash'>;
