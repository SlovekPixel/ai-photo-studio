import { HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IAuthProviderPort } from '~/core/auth/application/ports/auth-provider.port';
import type { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import type { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import type { SessionService } from '~/core/auth/application/services/session.service';
import { LoginUseCase } from '~/core/auth/application/use-cases/login.use-case';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const credentials = { login: 'admin', password: 'admin' };
const client = { ip: '10.0.0.1' };
const user = { id: 'admin', login: 'admin', isAdmin: true };
const session = { id: 'sid', user, refreshTokenId: 'jti', createdAt: 0, lastActivityAt: 0 };
const tokens = {
  accessToken: 'access',
  refreshToken: 'refresh',
  sessionExpiresAt: new Date('2026-10-26T00:00:00.000Z'),
};

const catchError = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Ожидалась ошибка');
    },
    (error: unknown) => error as ErrorWithDetails,
  );

describe('LoginUseCase', () => {
  const authProvider = mock<IAuthProviderPort>();
  const sessionService = mock<SessionService>();
  const authTokens = mock<AuthTokensService>();
  const ipBlock = mock<IpBlockService>();
  const useCase = new LoginUseCase(authProvider, sessionService, authTokens, ipBlock);

  beforeEach(() => {
    mockReset(authProvider);
    mockReset(sessionService);
    mockReset(authTokens);
    mockReset(ipBlock);
  });

  it('Должен создавать сессию, выдавать токены, обнулять счётчик ошибок IP и запоминать вход', async () => {
    authProvider.checkCredentials.mockResolvedValue({ status: 'valid', user });
    authProvider.isActive.mockResolvedValue(true);
    sessionService.create.mockResolvedValue(session);
    authTokens.issue.mockResolvedValue(tokens);

    await expect(useCase.execute(credentials, client)).resolves.toEqual({ user, ...tokens });
    expect(sessionService.create).toHaveBeenCalledWith(user);
    expect(ipBlock.reset).toHaveBeenCalledWith(client.ip);
    expect(authProvider.recordLogin).toHaveBeenCalledWith(user, new Date(session.createdAt));
  });

  it('Должен отзывать сессию, если пользователя заблокировали, пока шёл вход', async () => {
    authProvider.checkCredentials.mockResolvedValue({ status: 'valid', user });
    // блокировка прошла после проверки пароля, но до появления сессии
    authProvider.isActive.mockResolvedValue(false);
    sessionService.create.mockResolvedValue(session);

    const error = await catchError(useCase.execute(credentials, client));

    expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    expect(sessionService.revoke).toHaveBeenCalledWith(session.id);
    expect(authTokens.issue).not.toHaveBeenCalled();
  });

  it('Должен отвечать 403 заблокированному пользователю без сессии и без штрафа IP', async () => {
    authProvider.checkCredentials.mockResolvedValue({ status: 'disabled' });

    const error = await catchError(useCase.execute(credentials, client));

    expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    expect(error.message).toBe('Учётная запись заблокирована администратором');
    expect(ipBlock.registerFailure).not.toHaveBeenCalled();
    expect(sessionService.create).not.toHaveBeenCalled();
    expect(authProvider.recordLogin).not.toHaveBeenCalled();
  });

  it('Должен засчитывать ошибку IP и отвечать 401 с номером попытки', async () => {
    authProvider.checkCredentials.mockResolvedValue({ status: 'invalid' });
    ipBlock.registerFailure.mockResolvedValue({ failures: 1, maxFailures: 3, blockedUntil: null });

    const error = await catchError(useCase.execute(credentials, client));

    expect(error).toBeInstanceOf(ErrorWithDetails);
    expect(error.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
    expect(error.message).toBe('Неверный логин или пароль');
    expect(error.details).toBe('Неудачная попытка 1 из 3');
    expect(ipBlock.registerFailure).toHaveBeenCalledWith(client.ip, 'Неверный логин или пароль');
    expect(sessionService.create).not.toHaveBeenCalled();
  });

  it('Должен отвечать 429, если эта ошибка заблокировала IP', async () => {
    authProvider.checkCredentials.mockResolvedValue({ status: 'invalid' });
    ipBlock.registerFailure.mockResolvedValue({
      failures: 3,
      maxFailures: 3,
      blockedUntil: new Date(Date.now() + 10 * 60_000),
    });

    const error = await catchError(useCase.execute(credentials, client));

    expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(error.details).toBe('Попробуйте через 10 мин.');
  });
});
