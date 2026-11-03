import { HttpStatus, type HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IAccountsRepositoryPort } from '~/core/accounts/application/ports/accounts-repository.port';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import type { IInviteStorePort } from '~/modules/users/application/ports/invite-store.port';
import { CreateInviteUseCase } from '~/modules/users/application/use-cases/create-invite.use-case';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const MINUTE = 60_000;
const payload = { login: 'maria', description: 'Мария, ретушёр' };

const invite = (login: string): InviteRecordType => ({
  login,
  description: '',
  createdAt: new Date(),
  expiresAt: new Date(Date.now() + MINUTE),
});

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException,
  );

describe('CreateInviteUseCase', () => {
  const accounts = mock<IAccountsRepositoryPort>();
  const invites = mock<IInviteStorePort>();
  const useCase = new CreateInviteUseCase(createConfigStub(), accounts, invites);

  beforeEach(() => {
    mockReset(accounts);
    mockReset(invites);
    accounts.findByLogin.mockResolvedValue(null);
    accounts.count.mockResolvedValue(0);
    invites.findAll.mockResolvedValue([]);
    invites.create.mockResolvedValue('created');
  });

  it('Должен создавать ссылку на 5 минут со случайным токеном', async () => {
    const startedAt = Date.now();

    const { token, invite: created } = await useCase.execute(payload);

    expect(token).toMatch(/^[\w-]{43}$/);
    expect(created).toMatchObject(payload);
    expect(Date.parse(created.expiresAt) - Date.parse(created.createdAt)).toBe(5 * MINUTE);
    expect(Date.parse(created.createdAt)).toBeGreaterThanOrEqual(startedAt);
    expect(invites.create).toHaveBeenCalledWith(expect.objectContaining(payload), token, 1);
  });

  it('Должен выдавать разные токены на каждую ссылку', async () => {
    const first = await useCase.execute(payload);
    const second = await useCase.execute(payload);

    expect(first.token).not.toBe(second.token);
  });

  it('Должен запрещать ник администратора из env, даже переименованного', async () => {
    const renamed = new CreateInviteUseCase(
      createConfigStub({ ADMIN_LOGIN: 'owner' }),
      accounts,
      invites,
    );

    const error = await catchError(renamed.execute({ ...payload, login: 'Owner' }));

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.message).toBe('Этот ник зарезервирован');
    expect(invites.create).not.toHaveBeenCalled();
  });

  it('Должен отказывать, если пользователь с таким ником уже есть', async () => {
    accounts.findByLogin.mockResolvedValue(mock<AccountType>());

    const error = await catchError(useCase.execute(payload));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error.message).toBe('Пользователь с таким ником уже есть');
  });

  it('Должен отказывать, если на этот ник уже есть ссылка, в любом регистре', async () => {
    invites.findAll.mockResolvedValue([invite('MARIA')]);

    const error = await catchError(useCase.execute(payload));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error.message).toBe('На этот ник уже есть действующая ссылка');
  });

  it('Должен держать одновременно только одну действующую ссылку', async () => {
    invites.findAll.mockResolvedValue([invite('ivan')]);

    const error = await catchError(useCase.execute(payload));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error.message).toBe('Уже есть действующая ссылка-приглашение');
    expect(invites.create).not.toHaveBeenCalled();
  });

  it('Должен считать в лимите пользователей администратора', async () => {
    // 1 администратор + 8 пользователей = 9: последнее, десятое место свободно
    accounts.count.mockResolvedValue(8);
    await expect(useCase.execute(payload)).resolves.toBeDefined();

    accounts.count.mockResolvedValue(9);
    const error = await catchError(useCase.execute(payload));

    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error.message).toBe('Достигнут лимит: 10 пользователей, включая администратора');
  });

  it.each([
    ['login-taken', 'На этот ник уже есть действующая ссылка'],
    ['limit-reached', 'Уже есть действующая ссылка-приглашение'],
  ] as const)(
    'Должен отказывать, если параллельный запрос успел первым (%s)',
    async (result, message) => {
      invites.create.mockResolvedValue(result);

      const error = await catchError(useCase.execute(payload));

      expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(error.message).toBe(message);
    },
  );
});
