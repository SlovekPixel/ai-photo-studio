import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType, LoginType } from 'types/auth';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import {
  PASSWORD_HASHER_PORT,
  type IPasswordHasherPort,
} from '~/core/accounts/application/ports/password-hasher.port';
import { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';
import type { IAuthProviderPort } from '~/core/auth/application/ports/auth-provider.port';
import type { CredentialsCheckType } from '~/core/auth/domain/types/credentials-check.type';

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** Сравнение за постоянное время: хэш выравнивает длину, timingSafeEqual не даёт подбирать по времени ответа. */
const safeEqual = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b));

const INVALID: CredentialsCheckType = { status: 'invalid' };

/**
 * Логин администратора задан в конфиге, пароль проверяет AdminPasswordService.
 * Флаг isAdmin живёт в сессии до выхода и уходит на фронт.
 */
@Injectable()
export class AccountsAuthProviderAdapter implements IAuthProviderPort {
  /** Хэш случайного пароля: проверяется вместо пароля несуществующего пользователя. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly admin: AdminPasswordService,
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT)
    private readonly hasher: IPasswordHasherPort,
  ) {}

  async checkCredentials({ login, password }: LoginType): Promise<CredentialsCheckType> {
    const adminLogin = this.admin.login;

    if (safeEqual(login, adminLogin)) {
      const verified = await this.admin.verify(password);
      if (!verified) return INVALID;

      return {
        status: 'valid',
        user: { id: adminLogin, login: adminLogin, isAdmin: true },
        ...(verified.revision ? { adminPasswordRevision: verified.revision } : {}),
      };
    }

    const account = await this.accounts.findByLogin(login);
    // Хэш считается и для несуществующего ника: по времени ответа не понять, есть ли такой пользователь
    this.dummyHash ??= this.hasher.hash(randomUUID());
    const isPasswordValid = await this.hasher.verify(
      password,
      account?.passwordHash ?? (await this.dummyHash),
    );

    if (!account || !isPasswordValid) return INVALID;
    // о блокировке говорим только тому, кто знает пароль
    if (account.disabledAt) return { status: 'disabled' };

    // параметры хэширования усилили — старый хэш пересчитываем, пока пароль под рукой
    if (this.hasher.needsRehash(account.passwordHash))
      await this.accounts.setPasswordHash(account.id, await this.hasher.hash(password));

    return { status: 'valid', user: { id: account.id, login: account.login, isAdmin: false } };
  }

  async recordLogin(user: AuthUserType, at: Date): Promise<void> {
    // администратора нет в БД — его входы видно только в журнале
    if (user.isAdmin) return;

    await this.accounts.setLastLoginAt(user.id, at);
  }

  async isActive(user: AuthUserType): Promise<boolean> {
    if (user.isAdmin) return true;

    const account = await this.accounts.findById(user.id);

    return Boolean(account && !account.disabledAt);
  }
}
