import { HttpStatus, UnauthorizedException, type HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { ITokenPort } from '~/core/auth/application/ports/token.port';
import type { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import type { SessionService } from '~/core/auth/application/services/session.service';
import { AuthenticateUseCase } from '~/core/auth/application/use-cases/authenticate.use-case';

const client = { ip: '10.0.0.1' };
const session = {
  id: 'sid',
  user: { id: 'admin', login: 'admin', isAdmin: true },
  refreshTokenId: 'jti',
  createdAt: 0,
  lastActivityAt: 0,
};

describe('AuthenticateUseCase', () => {
  const tokens = mock<ITokenPort>();
  const sessionService = mock<SessionService>();
  const ipBlock = mock<IpBlockService>();
  const useCase = new AuthenticateUseCase(tokens, sessionService, ipBlock);

  beforeEach(() => {
    mockReset(tokens);
    mockReset(sessionService);
    mockReset(ipBlock);
  });

  it('Должен возвращать живую сессию и засчитывать активность', async () => {
    tokens.verifyAccess.mockResolvedValue({ sub: 'admin', sid: 'sid' });
    sessionService.validate.mockResolvedValue(session);

    await expect(useCase.execute('access', client)).resolves.toBe(session);
    expect(sessionService.validate).toHaveBeenCalledWith('sid');
  });

  it('Должен засчитывать запрос без токена как ошибку IP', async () => {
    ipBlock.registerFailure.mockResolvedValue({ failures: 2, maxFailures: 3, blockedUntil: null });

    const error: HttpException = await useCase.execute(null, client).catch((caught) => caught);

    expect(error.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
    expect(error.getResponse()).toBe('Требуется авторизация');
    expect(ipBlock.registerFailure).toHaveBeenCalledWith(client.ip, 'Требуется авторизация');
  });

  it('Должен отвечать 429 на запрос без токена, который заблокировал IP', async () => {
    ipBlock.registerFailure.mockResolvedValue({
      failures: 3,
      maxFailures: 3,
      blockedUntil: new Date(Date.now() + 60_000),
    });

    const error: HttpException = await useCase.execute(null, client).catch((caught) => caught);

    expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('Должен отклонять невалидный токен, не засчитывая ошибку (истёкший токен — штатно)', async () => {
    tokens.verifyAccess.mockResolvedValue(null);

    await expect(useCase.execute('expired', client)).rejects.toThrow(
      new UnauthorizedException('Токен доступа недействителен или истёк'),
    );
    expect(ipBlock.registerFailure).not.toHaveBeenCalled();
  });

  it('Должен отклонять валидный JWT отозванной сессии', async () => {
    tokens.verifyAccess.mockResolvedValue({ sub: 'admin', sid: 'sid' });
    sessionService.validate.mockResolvedValue(null);

    await expect(useCase.execute('access', client)).rejects.toThrow(
      new UnauthorizedException('Сессия истекла, войдите заново'),
    );
  });

  it('Должен отклонять токен, выданный другому пользователю этой сессии', async () => {
    tokens.verifyAccess.mockResolvedValue({ sub: 'root', sid: 'sid' });
    sessionService.validate.mockResolvedValue(session);

    await expect(useCase.execute('access', client)).rejects.toThrow(UnauthorizedException);
  });
});
