import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { ITokenPort } from '~/core/auth/application/ports/token.port';
import type { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import type { SessionService } from '~/core/auth/application/services/session.service';
import { RefreshUseCase } from '~/core/auth/application/use-cases/refresh.use-case';

const user = { id: 'admin', login: 'admin', isAdmin: true };
const rotatedSession = {
  id: 'sid',
  user,
  refreshTokenId: 'new-jti',
  createdAt: 0,
  lastActivityAt: 0,
};
const issued = {
  accessToken: 'access',
  refreshToken: 'refresh',
  sessionExpiresAt: new Date('2026-10-26T00:00:00.000Z'),
};

describe('RefreshUseCase', () => {
  const tokens = mock<ITokenPort>();
  const sessionService = mock<SessionService>();
  const authTokens = mock<AuthTokensService>();
  const useCase = new RefreshUseCase(tokens, sessionService, authTokens);

  beforeEach(() => {
    mockReset(tokens);
    mockReset(sessionService);
    mockReset(authTokens);
  });

  it('Должен ротировать refresh и выдавать новую пару токенов', async () => {
    tokens.verifyRefresh.mockResolvedValue({ sid: 'sid', jti: 'old-jti' });
    sessionService.rotateRefreshToken.mockResolvedValue(rotatedSession);
    authTokens.issue.mockResolvedValue(issued);

    await expect(useCase.execute('refresh-token')).resolves.toEqual({ user, ...issued });
    expect(sessionService.rotateRefreshToken).toHaveBeenCalledWith('sid', 'old-jti');
    expect(authTokens.issue).toHaveBeenCalledWith(rotatedSession);
  });

  it('Должен требовать авторизацию без refresh-cookie', async () => {
    await expect(useCase.execute(undefined)).rejects.toThrow(
      new UnauthorizedException('Требуется авторизация'),
    );
  });

  it('Должен отклонять невалидный refresh-токен', async () => {
    tokens.verifyRefresh.mockResolvedValue(null);

    await expect(useCase.execute('forged')).rejects.toThrow(
      new UnauthorizedException('Сессия истекла, войдите заново'),
    );
    expect(sessionService.rotateRefreshToken).not.toHaveBeenCalled();
  });

  it('Должен отклонять refresh, если сессии уже нет', async () => {
    tokens.verifyRefresh.mockResolvedValue({ sid: 'sid', jti: 'jti' });
    sessionService.rotateRefreshToken.mockResolvedValue(null);

    await expect(useCase.execute('refresh-token')).rejects.toThrow(UnauthorizedException);
    expect(authTokens.issue).not.toHaveBeenCalled();
  });
});
