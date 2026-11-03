import { HttpStatus, type HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IAccountsRepositoryPort } from '~/core/accounts/application/ports/accounts-repository.port';
import type { IPasswordHasherPort } from '~/core/accounts/application/ports/password-hasher.port';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import type { IInviteStorePort } from '~/modules/users/application/ports/invite-store.port';
import { RegisterByInviteUseCase } from '~/modules/users/application/use-cases/register-by-invite.use-case';

const invite = {
  login: 'Maria',
  description: 'Мария, ретушёр',
  createdAt: new Date(),
  expiresAt: new Date(Date.now() + 60_000),
};
const registration = { token: 'token', password: 'password-1', passwordConfirm: 'password-1' };
const account: AccountType = {
  id: 'maria-id',
  login: 'Maria',
  description: invite.description,
  passwordHash: 'hash',
  createdAt: new Date(),
  lastLoginAt: null,
  disabledAt: null,
};

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException,
  );

describe('RegisterByInviteUseCase', () => {
  const invites = mock<IInviteStorePort>();
  const accounts = mock<IAccountsRepositoryPort>();
  const hasher = mock<IPasswordHasherPort>();
  const useCase = new RegisterByInviteUseCase(invites, accounts, hasher);

  beforeEach(() => {
    mockReset(invites);
    mockReset(accounts);
    mockReset(hasher);
    invites.findByToken.mockResolvedValue(invite);
    invites.consume.mockResolvedValue(invite);
    accounts.findByLogin.mockResolvedValue(null);
    accounts.count.mockResolvedValue(0);
    accounts.create.mockResolvedValue(account);
    hasher.hash.mockResolvedValue('hash');
  });

  it('Должен создавать учётную запись с ником и описанием из ссылки и хэшем пароля', async () => {
    await expect(useCase.execute(registration)).resolves.toEqual({ login: 'Maria' });

    expect(hasher.hash).toHaveBeenCalledWith('password-1');
    expect(invites.consume).toHaveBeenCalledWith('token');
    expect(accounts.create).toHaveBeenCalledWith({
      login: 'Maria',
      description: 'Мария, ретушёр',
      passwordHash: 'hash',
    });
  });

  it('Должен отвечать 404 на недействительную или истёкшую ссылку', async () => {
    invites.findByToken.mockResolvedValue(null);

    const error = await catchError(useCase.execute(registration));

    expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(error.message).toBe('Ссылка недействительна или устарела');
    expect(accounts.create).not.toHaveBeenCalled();
  });

  it('Должен пускать по ссылке только одну из одновременных регистраций', async () => {
    invites.consume.mockResolvedValue(null);

    const error = await catchError(useCase.execute(registration));

    expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(accounts.create).not.toHaveBeenCalled();
  });

  it('Должен считать, что место ссылки уже закреплено, и проверять лимит без неё', async () => {
    // 1 администратор + 8 пользователей + эта ссылка = 10 — регистрация проходит
    accounts.count.mockResolvedValue(8);
    await expect(useCase.execute(registration)).resolves.toBeDefined();

    accounts.count.mockResolvedValue(9);
    const error = await catchError(useCase.execute(registration));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(invites.consume).toHaveBeenCalledOnce();
  });

  it('Должен не сжигать ссылку, если ник уже занят', async () => {
    accounts.findByLogin.mockResolvedValue(account);

    const error = await catchError(useCase.execute(registration));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(invites.consume).not.toHaveBeenCalled();
  });
});
