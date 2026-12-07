export const ADMIN_CREDENTIALS_PORT = Symbol('IAdminCredentialsPort');

export interface AdminCredentialRecordType {
  passwordHash: string;
  revision: string;
}

export interface IAdminCredentialsPort {
  find(login: string): AdminCredentialRecordType | undefined;
  /** Обновляет только ту запись, чей пароль уже проверили. */
  replace(
    login: string,
    previous: string | undefined,
    credential: AdminCredentialRecordType,
  ): boolean;
}
