import type { AuthUserType, LoginType } from 'types/auth';
import type { CredentialsCheckType } from '~/core/auth/domain/types/credentials-check.type';

export const AUTH_PROVIDER_PORT = Symbol('IAuthProviderPort');

/** Источник учётных записей администратора и пользователей. */
export interface IAuthProviderPort {
  checkCredentials(credentials: LoginType): Promise<CredentialsCheckType>;
  /** Запоминает время успешного входа. */
  recordLogin(user: AuthUserType, at: Date): Promise<void>;
  /** Учётная запись существует и не заблокирована. */
  isActive(user: AuthUserType): Promise<boolean>;
}
