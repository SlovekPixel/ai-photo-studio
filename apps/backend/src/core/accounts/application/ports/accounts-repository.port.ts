import type { AccountType, NewAccountType } from '~/core/accounts/domain/types/account.type';

export const ACCOUNTS_REPOSITORY_PORT = Symbol('IAccountsRepositoryPort');

/** Учётные записи пользователей. Ник уникален без учёта регистра. */
export interface IAccountsRepositoryPort {
  /** Все записи, старые первыми. */
  findAll(): Promise<AccountType[]>;
  findById(id: string): Promise<AccountType | null>;
  /** Поиск по нику без учёта регистра. */
  findByLogin(login: string): Promise<AccountType | null>;
  count(): Promise<number>;
  /** Созданная запись или null, если ник уже занят. */
  create(account: NewAccountType): Promise<AccountType | null>;
  /** Обновлённая запись или null, если записи нет. */
  setDisabledAt(id: string, disabledAt: Date | null): Promise<AccountType | null>;
  setLastLoginAt(id: string, lastLoginAt: Date): Promise<void>;
  setPasswordHash(id: string, passwordHash: string): Promise<void>;
  /** false — записи не было. */
  delete(id: string): Promise<boolean>;
}
