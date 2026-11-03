import type { AuthUserType, LoginType } from 'types/auth';
import type { CredentialsCheckType } from '~/core/auth/domain/types/credentials-check.type';

export const AUTH_PROVIDER_PORT = Symbol('IAuthProviderPort');

/** Источник пользователей. Сейчас — администратор из env и учётные записи из БД. */
export interface IAuthProviderPort {
  checkCredentials(credentials: LoginType): Promise<CredentialsCheckType>;
  /** Запоминает время успешного входа. */
  recordLogin(user: AuthUserType, at: Date): Promise<void>;
  /** Учётная запись существует и не заблокирована. */
  isActive(user: AuthUserType): Promise<boolean>;
}
