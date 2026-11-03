import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AUTH_MESSAGES } from '~/core/auth/application/constants/auth-messages';
import { TOKEN_PORT, type ITokenPort } from '~/core/auth/application/ports/token.port';
import { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import { SessionService } from '~/core/auth/application/services/session.service';
import type { AuthResultType } from '~/core/auth/domain/types/auth-result.type';

/** Новый access и ротированный refresh. Продлевает idle-таймер, но не максимальный срок сессии. */
@Injectable()
export class RefreshUseCase {
  constructor(
    @Inject(TOKEN_PORT)
    private readonly tokens: ITokenPort,
    private readonly sessionService: SessionService,
    private readonly authTokens: AuthTokensService,
  ) {}

  async execute(refreshToken: string | undefined): Promise<AuthResultType> {
    if (!refreshToken) throw new UnauthorizedException(AUTH_MESSAGES.unauthorized);

    const payload = await this.tokens.verifyRefresh(refreshToken);
    if (!payload) throw new UnauthorizedException(AUTH_MESSAGES.sessionExpired);

    const session = await this.sessionService.rotateRefreshToken(payload.sid, payload.jti);
    if (!session) throw new UnauthorizedException(AUTH_MESSAGES.sessionExpired);

    return { user: session.user, ...(await this.authTokens.issue(session)) };
  }
}
