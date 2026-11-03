import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { UserType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import { toUser } from '~/modules/users/application/mappers/users.mapper';

/** Снимает блокировку: пользователь снова может войти со своим паролем. */
@Injectable()
export class EnableUserUseCase {
  private readonly logger = new Logger('Users');

  constructor(
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
  ) {}

  async execute(id: string): Promise<UserType> {
    const account = await this.accounts.findById(id);
    if (!account) throw new NotFoundException(USERS_MESSAGES.userNotFound);
    if (!account.disabledAt) return toUser(account);

    const enabled = await this.accounts.setDisabledAt(id, null);
    if (!enabled) throw new NotFoundException(USERS_MESSAGES.userNotFound);

    this.logger.log(`Пользователь ${account.login} разблокирован`);

    return toUser(enabled);
  }
}
