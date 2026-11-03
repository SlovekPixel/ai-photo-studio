import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { ITokenPort } from '~/core/auth/application/ports/token.port';
import { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import type { SessionService } from '~/core/auth/application/services/session.service';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const ACCESS_TTL = 5 * 60_000;
const NOW = new Date('2026-10-25T12:00:00.000Z').getTime();

const session = {
  id: 'sid',
  user: { id: 'admin', login: 'admin', isAdmin: true },
  refreshTokenId: 'jti',
  createdAt: NOW,
  lastActivityAt: NOW,
};

describe('AuthTokensService', () => {
  const tokens = mock<ITokenPort>();
  const sessionService = mock<SessionService>();
  const service = new AuthTokensService(
    tokens,
    sessionService,
    createConfigStub({ JWT_ACCESS_EXPIRES_IN: ACCESS_TTL }),
  );

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    tokens.signAccess.mockResolvedValue('access');
    tokens.signRefresh.mockResolvedValue('refresh');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен выпускать access на свой срок, а refresh — до конца сессии', async () => {
    const sessionExpiresAt = new Date(NOW + 12 * 3_600_000);
    sessionService.getExpiresAt.mockReturnValue(sessionExpiresAt);

    await expect(service.issue(session)).resolves.toEqual({
      accessToken: 'access',
      refreshToken: 'refresh',
      sessionExpiresAt,
    });
    expect(tokens.signAccess).toHaveBeenCalledWith(
      { sub: 'admin', sid: 'sid' },
      new Date(NOW + ACCESS_TTL),
    );
    expect(tokens.signRefresh).toHaveBeenCalledWith({ sid: 'sid', jti: 'jti' }, sessionExpiresAt);
  });

  it('Должен укорачивать access, если сессия закончится раньше', async () => {
    const sessionExpiresAt = new Date(NOW + 60_000);
    sessionService.getExpiresAt.mockReturnValue(sessionExpiresAt);

    await service.issue(session);

    expect(tokens.signAccess).toHaveBeenLastCalledWith(expect.anything(), sessionExpiresAt);
  });
});
