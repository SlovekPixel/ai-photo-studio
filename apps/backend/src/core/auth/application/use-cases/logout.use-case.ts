import { Inject, Injectable } from '@nestjs/common';
import { TOKEN_PORT, type ITokenPort } from '~/core/auth/application/ports/token.port';
import { SessionService } from '~/core/auth/application/services/session.service';

/** Отзывает сессию по refresh-токену. Работает и с истёкшим access — выйти можно всегда. */
@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(TOKEN_PORT)
    private readonly tokens: ITokenPort,
    private readonly sessionService: SessionService,
  ) {}

  async execute(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;

    const payload = await this.tokens.verifyRefresh(refreshToken);

    // невалидный токен ни на какую живую сессию не указывает — отзывать нечего
    if (payload) await this.sessionService.revoke(payload.sid);
  }
}
