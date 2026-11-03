import { HttpStatus, type HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IAccountsRepositoryPort } from '~/core/accounts/application/ports/accounts-repository.port';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import type { RevokeUserSessionsUseCase } from '~/core/auth/application/use-cases/revoke-user-sessions.use-case';
import type { StopOwnerGenerationsUseCase } from '~/modules/generations/application/use-cases/stop-owner-generations.use-case';
import { DeleteUserUseCase } from '~/modules/users/application/use-cases/delete-user.use-case';
import { DisableUserUseCase } from '~/modules/users/application/use-cases/disable-user.use-case';
import { EnableUserUseCase } from '~/modules/users/application/use-cases/enable-user.use-case';

const DISABLED_AT = new Date('2026-10-25T10:00:00.000Z');

const account: AccountType = {
  id: 'maria-id',
  login: 'maria',
  description: 'Мария, ретушёр',
  passwordHash: 'hash',
  createdAt: new Date('2026-10-24T10:00:00.000Z'),
  lastLoginAt: null,
  disabledAt: null,
};
const disabledAccount = { ...account, disabledAt: DISABLED_AT };

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as HttpException,
  );

describe('Блокировка, разблокировка и удаление пользователя', () => {
  const accounts = mock<IAccountsRepositoryPort>();
  const revokeUserSessions = mock<RevokeUserSessionsUseCase>();
  const stopOwnerGenerations = mock<StopOwnerGenerationsUseCase>();

  beforeEach(() => {
    mockReset(accounts);
    mockReset(revokeUserSessions);
    revokeUserSessions.execute.mockResolvedValue(2);
    mockReset(stopOwnerGenerations);
    stopOwnerGenerations.execute.mockResolvedValue(1);
  });

  describe('DisableUserUseCase', () => {
    const useCase = new DisableUserUseCase(accounts, revokeUserSessions, stopOwnerGenerations);

    it('Должен блокировать, сразу обрывать все сессии и останавливать генерации', async () => {
      accounts.findById.mockResolvedValue(account);
      accounts.setDisabledAt.mockResolvedValue(disabledAccount);

      await expect(useCase.execute('maria-id')).resolves.toMatchObject({
        login: 'maria',
        disabledAt: DISABLED_AT.toISOString(),
      });
      expect(accounts.setDisabledAt).toHaveBeenCalledWith('maria-id', expect.any(Date));
      expect(revokeUserSessions.execute).toHaveBeenCalledWith('maria-id');
      expect(stopOwnerGenerations.execute).toHaveBeenCalledWith('maria-id');
    });

    it('Должен не сдвигать дату повторной блокировкой, но всё равно обрывать сессии', async () => {
      accounts.findById.mockResolvedValue(disabledAccount);

      await expect(useCase.execute('maria-id')).resolves.toMatchObject({
        disabledAt: DISABLED_AT.toISOString(),
      });
      expect(accounts.setDisabledAt).not.toHaveBeenCalled();
      expect(revokeUserSessions.execute).toHaveBeenCalledWith('maria-id');
    });

    it('Должен отвечать 404 на неизвестного пользователя', async () => {
      accounts.findById.mockResolvedValue(null);

      expect((await catchError(useCase.execute('ghost'))).getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(revokeUserSessions.execute).not.toHaveBeenCalled();
    });
  });

  describe('EnableUserUseCase', () => {
    const useCase = new EnableUserUseCase(accounts);

    it('Должен снимать блокировку', async () => {
      accounts.findById.mockResolvedValue(disabledAccount);
      accounts.setDisabledAt.mockResolvedValue(account);

      await expect(useCase.execute('maria-id')).resolves.toMatchObject({ disabledAt: null });
      expect(accounts.setDisabledAt).toHaveBeenCalledWith('maria-id', null);
    });

    it('Должен ничего не менять у активного пользователя', async () => {
      accounts.findById.mockResolvedValue(account);

      await expect(useCase.execute('maria-id')).resolves.toMatchObject({ disabledAt: null });
      expect(accounts.setDisabledAt).not.toHaveBeenCalled();
    });
  });

  describe('DeleteUserUseCase', () => {
    const useCase = new DeleteUserUseCase(accounts, revokeUserSessions, stopOwnerGenerations);

    it('Должен удалять запись, обрывать сессии и останавливать генерации', async () => {
      accounts.findById.mockResolvedValue(account);
      accounts.delete.mockResolvedValue(true);

      await expect(useCase.execute('maria-id')).resolves.toMatchObject({ login: 'maria' });
      expect(accounts.delete).toHaveBeenCalledWith('maria-id');
      expect(revokeUserSessions.execute).toHaveBeenCalledWith('maria-id');
      expect(stopOwnerGenerations.execute).toHaveBeenCalledWith('maria-id');
    });

    it('Должен отвечать 404, если пользователя уже нет', async () => {
      accounts.findById.mockResolvedValue(null);

      expect((await catchError(useCase.execute('ghost'))).getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(revokeUserSessions.execute).not.toHaveBeenCalled();
    });
  });
});
