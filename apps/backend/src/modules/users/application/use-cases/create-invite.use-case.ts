import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { MAX_ACTIVE_INVITES } from 'constants/users';
import type { CreatedInviteType, CreateInviteType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import {
  createActiveInviteLimitError,
  createUsersLimitError,
} from '~/modules/users/application/errors/users-errors';
import { toInvite } from '~/modules/users/application/mappers/users.mapper';
import {
  INVITE_STORE_PORT,
  type IInviteStorePort,
} from '~/modules/users/application/ports/invite-store.port';
import { isReservedLogin, isSameLogin } from '~/modules/users/domain/rules/login.rule';
import { hasFreeInviteSlot, hasFreeUserSlot } from '~/modules/users/domain/rules/users-limit.rule';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';

/** 256 бит случайности: токен не подобрать за время жизни ссылки. */
const INVITE_TOKEN_BYTES = 32;

/**
 * Ссылка-приглашение на заданный ник. Живёт INVITE_TTL, потом хранилище удаляет её само.
 * Одновременно действует не больше MAX_ACTIVE_INVITES ссылок — чтобы ими нельзя было спамить.
 */
@Injectable()
export class CreateInviteUseCase {
  private readonly logger = new Logger('Users');

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    @Inject(INVITE_STORE_PORT)
    private readonly invites: IInviteStorePort,
  ) {}

  async execute({ login, description }: CreateInviteType): Promise<CreatedInviteType> {
    // admin отсекла уже zod-схема; здесь — ещё и ник администратора из env, если его сменили
    if (isReservedLogin(login, this.config.get('ADMIN_LOGIN')))
      throw new BadRequestException(USERS_MESSAGES.loginReserved);

    const [account, accountsCount, activeInvites] = await Promise.all([
      this.accounts.findByLogin(login),
      this.accounts.count(),
      this.invites.findAll(),
    ]);

    if (account) throw new ConflictException(USERS_MESSAGES.loginTaken);
    if (activeInvites.some((invite) => isSameLogin(invite.login, login)))
      throw new ConflictException(USERS_MESSAGES.inviteExists);
    if (!hasFreeInviteSlot(activeInvites.length)) throw createActiveInviteLimitError();
    if (!hasFreeUserSlot({ accounts: accountsCount, invites: activeInvites.length }))
      throw createUsersLimitError();

    const now = Date.now();
    const invite: InviteRecordType = {
      login,
      description,
      createdAt: new Date(now),
      expiresAt: new Date(now + this.config.get('INVITE_TTL')),
    };
    const token = randomBytes(INVITE_TOKEN_BYTES).toString('base64url');

    // Параллельный запрос мог успеть первым: хранилище перепроверяет ник и лимит одной операцией
    const result = await this.invites.create(invite, token, MAX_ACTIVE_INVITES);
    if (result === 'login-taken') throw new ConflictException(USERS_MESSAGES.inviteExists);
    if (result === 'limit-reached') throw createActiveInviteLimitError();

    this.logger.log(`Создана ссылка-приглашение для ${login}`);

    return { token, invite: toInvite(invite) };
  }
}
