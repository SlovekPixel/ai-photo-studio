import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import {
  INVITE_STORE_PORT,
  type IInviteStorePort,
} from '~/modules/users/application/ports/invite-store.port';

/** Отзывает неиспользованную ссылку: она перестаёт работать, место в лимите освобождается. */
@Injectable()
export class RevokeInviteUseCase {
  constructor(
    @Inject(INVITE_STORE_PORT)
    private readonly invites: IInviteStorePort,
  ) {}

  async execute(login: string): Promise<void> {
    if (!(await this.invites.revoke(login)))
      throw new NotFoundException(USERS_MESSAGES.activeInviteNotFound);
  }
}
