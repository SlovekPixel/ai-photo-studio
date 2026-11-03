import { Inject, Injectable } from '@nestjs/common';
import type { UsersListType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import { toUser } from '~/modules/users/application/mappers/users.mapper';

/** Пользователи из БД. Администратора среди них нет — он живёт в env. */
@Injectable()
export class GetUsersUseCase {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
  ) {}

  async execute(): Promise<UsersListType> {
    return { items: (await this.accounts.findAll()).map(toUser) };
  }
}
