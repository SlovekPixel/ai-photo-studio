import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { RegistrationResultType, RegistrationType } from 'types/users';
import {
  ACCOUNTS_REPOSITORY_PORT,
  type IAccountsRepositoryPort,
} from '~/core/accounts/application/ports/accounts-repository.port';
import {
  PASSWORD_HASHER_PORT,
  type IPasswordHasherPort,
} from '~/core/accounts/application/ports/password-hasher.port';
import { USERS_MESSAGES } from '~/modules/users/application/constants/users-messages';
import { createUsersLimitError } from '~/modules/users/application/errors/users-errors';
import {
  INVITE_STORE_PORT,
  type IInviteStorePort,
} from '~/modules/users/application/ports/invite-store.port';
import { hasFreeUserSlot } from '~/modules/users/domain/rules/users-limit.rule';

/** Пользователь задаёт пароль по ссылке — появляется учётная запись, ссылка сгорает. */
@Injectable()
export class RegisterByInviteUseCase {
  private readonly logger = new Logger('Users');

  constructor(
    @Inject(INVITE_STORE_PORT)
    private readonly invites: IInviteStorePort,
    @Inject(ACCOUNTS_REPOSITORY_PORT)
    private readonly accounts: IAccountsRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT)
    private readonly hasher: IPasswordHasherPort,
  ) {}

  async execute({ token, password }: RegistrationType): Promise<RegistrationResultType> {
    const invite = await this.invites.findByToken(token);
    if (!invite) throw new NotFoundException(USERS_MESSAGES.inviteNotFound);

    const [existing, accountsCount] = await Promise.all([
      this.accounts.findByLogin(invite.login),
      this.accounts.count(),
    ]);
    if (existing) throw new ConflictException(USERS_MESSAGES.loginTaken);
    // место этой ссылки переходит учётной записи — проверяем, что без неё лимит не превышен
    if (!hasFreeUserSlot({ accounts: accountsCount, invites: 0 })) throw createUsersLimitError();

    // хэш — до того, как сжечь ссылку: если он упадёт, ссылкой можно будет воспользоваться снова
    const passwordHash = await this.hasher.hash(password);

    // ссылка одноразовая: из двух одновременных регистраций по ней пройдёт одна
    if (!(await this.invites.consume(token)))
      throw new NotFoundException(USERS_MESSAGES.inviteNotFound);

    const account = await this.accounts.create({
      login: invite.login,
      description: invite.description,
      passwordHash,
    });
    if (!account) throw new ConflictException(USERS_MESSAGES.loginTaken);

    this.logger.log(`Зарегистрирован пользователь ${account.login}`);

    return { login: account.login };
  }
}
