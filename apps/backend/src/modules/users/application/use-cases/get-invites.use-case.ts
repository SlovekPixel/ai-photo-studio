import { Inject, Injectable } from '@nestjs/common';
import type { InvitesListType } from 'types/users';
import { toInvite } from '~/modules/users/application/mappers/users.mapper';
import {
  INVITE_STORE_PORT,
  type IInviteStorePort,
} from '~/modules/users/application/ports/invite-store.port';

/** Действующие ссылки: каждая уже занимает место в лимите пользователей. */
@Injectable()
export class GetInvitesUseCase {
  constructor(
    @Inject(INVITE_STORE_PORT)
    private readonly invites: IInviteStorePort,
  ) {}

  async execute(): Promise<InvitesListType> {
    return { items: (await this.invites.findAll()).map(toInvite) };
  }
}
