import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IAccountsRepositoryPort } from '~/core/accounts/application/ports/accounts-repository.port';
import type { AccountType } from '~/core/accounts/domain/types/account.type';
import { ScryptPasswordHasherAdapter } from '~/core/accounts/infrastructure/adapters/scrypt-password-hasher.adapter';
import { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';
import type { IAdminCredentialsPort } from '~/core/auth/application/ports/admin-credentials.port';
import { AccountsAuthProviderAdapter } from '~/core/auth/infrastructure/adapters/accounts-auth-provider.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import { createLegacyPasswordHash } from '~/shared/test-utils/create-legacy-password-hash';

const hasher = new ScryptPasswordHasherAdapter();

describe('AccountsAuthProviderAdapter', () => {
  const accounts = mock<IAccountsRepositoryPort>();
  const adapter = new AccountsAuthProviderAdapter(
    new AdminPasswordService(createConfigStub(), hasher, mock<IAdminCredentialsPort>()),
    accounts,
    hasher,
  );
  let maria: AccountType;

  beforeAll(async () => {
    maria = {
      id: 'maria-id',
      login: 'maria',
      description: 'Мария, ретушёр',
      passwordHash: await hasher.hash('maria-password'),
      createdAt: new Date(),
      lastLoginAt: null,
      disabledAt: null,
    };
  });

  beforeEach(() => {
    mockReset(accounts);
    accounts.findByLogin.mockResolvedValue(null);
  });

  describe('Администратор из env', () => {
    it('Должен пускать admin/admin по умолчанию, не заглядывая в БД', async () => {
      await expect(
        adapter.checkCredentials({ login: 'admin', password: 'admin' }),
      ).resolves.toEqual({
        status: 'valid',
        user: { id: 'admin', login: 'admin', isAdmin: true },
      });
      expect(accounts.findByLogin).not.toHaveBeenCalled();
    });

    it.each([
      { login: 'admin', password: 'wrong' },
      { login: 'admin', password: 'admin ' },
      { login: 'root', password: 'admin' },
    ])('Должен отклонять неверную пару $login / "$password"', async (credentials) => {
      await expect(adapter.checkCredentials(credentials)).resolves.toEqual({ status: 'invalid' });
    });

    it('Должен брать учётку администратора из конфига', async () => {
      const custom = new AccountsAuthProviderAdapter(
        new AdminPasswordService(
          createConfigStub({ ADMIN_LOGIN: 'owner', ADMIN_PASSWORD: 's3cret' }),
          hasher,
          mock<IAdminCredentialsPort>(),
        ),
        accounts,
        hasher,
      );

      await expect(
        custom.checkCredentials({ login: 'owner', password: 's3cret' }),
      ).resolves.toMatchObject({ user: { id: 'owner', login: 'owner', isAdmin: true } });
      await expect(custom.checkCredentials({ login: 'admin', password: 'admin' })).resolves.toEqual(
        { status: 'invalid' },
      );
    });
  });

  describe('Пользователи из БД', () => {
    it('Должен пускать пользователя по верному паролю, без прав администратора', async () => {
      accounts.findByLogin.mockResolvedValue(maria);

      await expect(
        adapter.checkCredentials({ login: 'Maria', password: 'maria-password' }),
      ).resolves.toEqual({
        status: 'valid',
        user: { id: 'maria-id', login: 'maria', isAdmin: false },
      });
      expect(accounts.findByLogin).toHaveBeenCalledWith('Maria');
      expect(accounts.setPasswordHash).not.toHaveBeenCalled();
    });

    it('Должен пересчитывать хэш со старыми параметрами при успешном входе', async () => {
      accounts.findByLogin.mockResolvedValue({
        ...maria,
        passwordHash: createLegacyPasswordHash('maria-password'),
      });

      await expect(
        adapter.checkCredentials({ login: 'maria', password: 'maria-password' }),
      ).resolves.toMatchObject({ status: 'valid' });

      const [id, rehashed] = accounts.setPasswordHash.mock.lastCall!;
      expect(id).toBe('maria-id');
      expect(hasher.needsRehash(rehashed)).toBe(false);
      await expect(hasher.verify('maria-password', rehashed)).resolves.toBe(true);
    });

    it('Должен отклонять неверный пароль и неизвестный ник одинаково', async () => {
      accounts.findByLogin.mockResolvedValueOnce(maria);

      await expect(
        adapter.checkCredentials({ login: 'maria', password: 'wrong-password' }),
      ).resolves.toEqual({ status: 'invalid' });
      await expect(
        adapter.checkCredentials({ login: 'ghost', password: 'maria-password' }),
      ).resolves.toEqual({ status: 'invalid' });
    });

    it('Должен сообщать о блокировке только при верном пароле', async () => {
      accounts.findByLogin.mockResolvedValue({ ...maria, disabledAt: new Date() });

      await expect(
        adapter.checkCredentials({ login: 'maria', password: 'maria-password' }),
      ).resolves.toEqual({ status: 'disabled' });
      await expect(
        adapter.checkCredentials({ login: 'maria', password: 'wrong-password' }),
      ).resolves.toEqual({ status: 'invalid' });
    });
  });

  describe('Активность учётной записи', () => {
    const user = { id: 'maria-id', login: 'maria', isAdmin: false };

    it('Должен считать активным существующего незаблокированного пользователя и администратора', async () => {
      accounts.findById.mockResolvedValue(maria);

      await expect(adapter.isActive(user)).resolves.toBe(true);
      await expect(adapter.isActive({ id: 'admin', login: 'admin', isAdmin: true })).resolves.toBe(
        true,
      );
    });

    it('Должен считать неактивным заблокированного и удалённого', async () => {
      accounts.findById.mockResolvedValueOnce({ ...maria, disabledAt: new Date() });
      await expect(adapter.isActive(user)).resolves.toBe(false);

      accounts.findById.mockResolvedValueOnce(null);
      await expect(adapter.isActive(user)).resolves.toBe(false);
    });
  });

  describe('Время входа', () => {
    it('Должен запоминать вход пользователя и пропускать администратора', async () => {
      const at = new Date('2026-10-25T12:00:00.000Z');

      await adapter.recordLogin({ id: 'maria-id', login: 'maria', isAdmin: false }, at);
      await adapter.recordLogin({ id: 'admin', login: 'admin', isAdmin: true }, at);

      expect(accounts.setLastLoginAt).toHaveBeenCalledExactlyOnceWith('maria-id', at);
    });
  });
});
