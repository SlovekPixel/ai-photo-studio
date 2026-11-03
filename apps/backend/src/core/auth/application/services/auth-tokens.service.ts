import { Inject, Injectable } from '@nestjs/common';
import { TOKEN_PORT, type ITokenPort } from '~/core/auth/application/ports/token.port';
import { SessionService } from '~/core/auth/application/services/session.service';
import type { IssuedTokensType } from '~/core/auth/domain/types/auth-result.type';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';

/** Выпускает пару access/refresh для сессии. Ни один токен не переживает саму сессию. */
@Injectable()
export class AuthTokensService {
  private readonly accessTtlMs: number;

  constructor(
    @Inject(TOKEN_PORT)
    private readonly tokens: ITokenPort,
    private readonly sessionService: SessionService,
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    this.accessTtlMs = config.get('JWT_ACCESS_EXPIRES_IN');
  }

  async issue(session: SessionType): Promise<IssuedTokensType> {
    const sessionExpiresAt = this.sessionService.getExpiresAt(session);
    // в последние минуты сессии access короче обычного — заканчивается вместе с ней
    const accessExpiresAt = new Date(
      Math.min(Date.now() + this.accessTtlMs, sessionExpiresAt.getTime()),
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.tokens.signAccess({ sub: session.user.id, sid: session.id }, accessExpiresAt),
      this.tokens.signRefresh({ sid: session.id, jti: session.refreshTokenId }, sessionExpiresAt),
    ]);

    return { accessToken, refreshToken, sessionExpiresAt };
  }
}
