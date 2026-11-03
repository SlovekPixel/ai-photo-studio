import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AUTH_MESSAGES } from '~/core/auth/application/constants/auth-messages';
import { createAuthFailureError } from '~/core/auth/application/errors/auth-errors';
import { TOKEN_PORT, type ITokenPort } from '~/core/auth/application/ports/token.port';
import { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import { SessionService } from '~/core/auth/application/services/session.service';
import type { ClientInfoType } from '~/core/auth/domain/types/ip-failures.type';
import type { SessionType } from '~/core/auth/domain/types/session.type';

/** Проверка access-токена на каждом защищённом запросе. Засчитывает запрос как активность. */
@Injectable()
export class AuthenticateUseCase {
  constructor(
    @Inject(TOKEN_PORT)
    private readonly tokens: ITokenPort,
    private readonly sessionService: SessionService,
    private readonly ipBlock: IpBlockService,
  ) {}

  async execute(accessToken: string | null, client: ClientInfoType): Promise<SessionType> {
    // Запрос без токена к закрытому эндпоинту — попытка перебора, а не штатный сценарий:
    // SPA всегда шлёт токен. Истёкший токен штатен (фронт сделает refresh) и не считается.
    if (!accessToken) {
      const result = await this.ipBlock.registerFailure(client.ip, AUTH_MESSAGES.unauthorized);

      throw createAuthFailureError(AUTH_MESSAGES.unauthorized, result);
    }

    const payload = await this.tokens.verifyAccess(accessToken);
    if (!payload) throw new UnauthorizedException(AUTH_MESSAGES.invalidAccessToken);

    // подпись верна, но сессию могли отозвать (logout) или она закончилась — правда в памяти
    const session = await this.sessionService.validate(payload.sid);
    if (!session || session.user.id !== payload.sub)
      throw new UnauthorizedException(AUTH_MESSAGES.sessionExpired);

    return session;
  }
}
