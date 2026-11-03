import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { UserType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import { RevokeUserSessionsUseCase } from '~/core/auth/application/use-cases/revoke-user-sessions.use-case';
import { StopOwnerGenerationsUseCase } from '~/modules/generations/application/use-cases/stop-owner-generations.use-case';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import { toUser } from '~/modules/users/application/mappers/users.mapper';

/** Блокирует пользователя: войти он больше не сможет, открытые сессии обрываются, генерации останавливаются. */
@Injectable()
export class DisableUserUseCase {
  private readonly logger = new Logger('Users');

  constructor(
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    private readonly revokeUserSessions: RevokeUserSessionsUseCase,
    private readonly stopOwnerGenerations: StopOwnerGenerationsUseCase,
  ) {}

  async execute(id: string): Promise<UserType> {
    const account = await this.accounts.findById(id);
    if (!account) throw new NotFoundException(USERS_MESSAGES.userNotFound);

    // повторная блокировка не сдвигает дату первой
    const disabled = account.disabledAt
      ? account
      : await this.accounts.setDisabledAt(id, new Date());
    if (!disabled) throw new NotFoundException(USERS_MESSAGES.userNotFound);

    // сессии обрываем и при повторной блокировке: гарантия, что пользователь точно выкинут
    const revoked = await this.revokeUserSessions.execute(id);
    // генерации на общий ключ дальше не идут: запущенные задачи дорабатывают, новые не начнутся
    const stopped = await this.stopOwnerGenerations.execute(id);
    this.logger.log(
      `Пользователь ${account.login} заблокирован, оборвано сессий: ${revoked}, остановлено генераций: ${stopped}`,
    );

    return toUser(disabled);
  }
}
