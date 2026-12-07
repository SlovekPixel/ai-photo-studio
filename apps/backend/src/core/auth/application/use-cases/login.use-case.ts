import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { LoginType } from 'types/auth';
import { AUTH_MESSAGES } from '~/core/auth/application/constants/auth-messages';
import { createAuthFailureError } from '~/core/auth/application/errors/auth-errors';
import {
  AUTH_PROVIDER_PORT,
  type IAuthProviderPort,
} from '~/core/auth/application/ports/auth-provider.port';
import { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import { SessionService } from '~/core/auth/application/services/session.service';
import type { AuthResultType } from '~/core/auth/domain/types/auth-result.type';
import type { ClientInfoType } from '~/core/auth/domain/types/ip-failures.type';

@Injectable()
export class LoginUseCase {
  constructor(
    @Inject(AUTH_PROVIDER_PORT)
    private readonly authProvider: IAuthProviderPort,
    private readonly sessionService: SessionService,
    private readonly authTokens: AuthTokensService,
    private readonly ipBlock: IpBlockService,
  ) {}

  async execute(credentials: LoginType, client: ClientInfoType): Promise<AuthResultType> {
    const check = await this.authProvider.checkCredentials(credentials);

    if (check.status === 'invalid') {
      const result = await this.ipBlock.registerFailure(
        client.ip,
        AUTH_MESSAGES.invalidCredentials,
      );

      throw createAuthFailureError(AUTH_MESSAGES.invalidCredentials, result);
    }

    // пароль верный — это не перебор, попытку не засчитываем
    if (check.status === 'disabled') throw new ForbiddenException(AUTH_MESSAGES.accountDisabled);

    const { user } = check;

    await this.ipBlock.reset(client.ip);
    const session = check.adminPasswordRevision
      ? await this.sessionService.create(user, check.adminPasswordRevision)
      : await this.sessionService.create(user);

    // Пока считался хэш пароля, администратор мог заблокировать или удалить пользователя:
    // его отзыв сессий прошёл раньше, чем появилась эта. Перепроверяем уже после создания.
    if (!(await this.authProvider.isActive(user))) {
      await this.sessionService.revoke(session.id);
      throw new ForbiddenException(AUTH_MESSAGES.accountDisabled);
    }

    const tokens = await this.authTokens.issue(session);
    await this.authProvider.recordLogin(user, new Date(session.createdAt));

    return { user, ...tokens };
  }
}
