import { Inject, Injectable } from '@nestjs/common';
import type { UsersListType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { toAdminUser, toUser } from '~/modules/users/application/mappers/users.mapper';

/** Все, кто может войти: первым — администратор из env, за ним — учётные записи из БД. */
@Injectable()
export class GetUsersUseCase {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
  ) {}

  async execute(): Promise<UsersListType> {
    const accounts = await this.accounts.findAll();

    return { items: [toAdminUser(this.config.get('ADMIN_LOGIN')), ...accounts.map(toUser)] };
  }
}
