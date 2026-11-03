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

/** Удаляет учётную запись и обрывает сессии. Ник освобождается — на него можно выдать новую ссылку. */
@Injectable()
export class DeleteUserUseCase {
  private readonly logger = new Logger('Users');

  constructor(
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    private readonly revokeUserSessions: RevokeUserSessionsUseCase,
    private readonly stopOwnerGenerations: StopOwnerGenerationsUseCase,
  ) {}

  /** Удалённый пользователь — для журнала. */
  async execute(id: string): Promise<UserType> {
    const account = await this.accounts.findById(id);
    if (!account || !(await this.accounts.delete(id)))
      throw new NotFoundException(USERS_MESSAGES.userNotFound);

    const revoked = await this.revokeUserSessions.execute(id);
    const stopped = await this.stopOwnerGenerations.execute(id);
    this.logger.log(
      `Пользователь ${account.login} удалён, оборвано сессий: ${revoked}, остановлено генераций: ${stopped}`,
    );

    return toUser(account);
  }
}
