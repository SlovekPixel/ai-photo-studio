import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { InvitePreviewType } from 'types/users';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import {
  INVITE_STORE_PORT,
  type IInviteStorePort,
} from '~/modules/users/application/ports/invite-store.port';

/** Страница регистрации: ник, на который выдана ссылка, и сколько она ещё действует. */
@Injectable()
export class CheckInviteUseCase {
  constructor(
    @Inject(INVITE_STORE_PORT)
    private readonly invites: IInviteStorePort,
  ) {}

  async execute(token: string): Promise<InvitePreviewType> {
    const invite = await this.invites.findByToken(token);
    if (!invite) throw new NotFoundException(USERS_MESSAGES.inviteNotFound);

    return { login: invite.login, expiresAt: invite.expiresAt.toISOString() };
  }
}
