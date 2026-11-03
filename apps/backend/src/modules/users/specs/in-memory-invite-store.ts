import type {
  IInviteStorePort,
  InviteCreateResultType,
} from '~/modules/users/application/ports/invite-store.port';
import { normalizeLogin } from '~/modules/users/domain/rules/login.rule';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';

/**
 * Ссылки-приглашения без Redis — для тестов: та же семантика, что у Redis-адаптера.
 * Срок сверяется при чтении, поэтому работает и с фейковыми таймерами.
 */
export class InMemoryInviteStore implements IInviteStorePort {
  /** Ключ — ник в нижнем регистре. */
  private readonly invites = new Map<string, { invite: InviteRecordType; token: string }>();

  async create(
    invite: InviteRecordType,
    token: string,
    maxActive: number,
  ): Promise<InviteCreateResultType> {
    const login = normalizeLogin(invite.login);

    if (this.findActive(login)) return 'login-taken';
    if (this.findAllActive().length >= maxActive) return 'limit-reached';

    this.invites.set(login, { invite, token });

    return 'created';
  }

  async findAll(): Promise<InviteRecordType[]> {
    // Map хранит порядок вставки — старые ссылки первыми
    return this.findAllActive().map(([, { invite }]) => invite);
  }

  async findByToken(token: string): Promise<InviteRecordType | null> {
    return this.findAllActive().find(([, stored]) => stored.token === token)?.[1].invite ?? null;
  }

  async consume(token: string): Promise<InviteRecordType | null> {
    const found = this.findAllActive().find(([, stored]) => stored.token === token);
    if (!found) return null;

    this.invites.delete(found[0]);

    return found[1].invite;
  }

  async revoke(login: string): Promise<boolean> {
    const key = normalizeLogin(login);

    return this.findActive(key) !== undefined && this.invites.delete(key);
  }

  private findAllActive() {
    return [...this.invites.keys()].flatMap((login) => {
      const stored = this.findActive(login);

      return stored ? [[login, stored] as const] : [];
    });
  }

  private findActive(login: string) {
    const stored = this.invites.get(login);
    if (!stored || stored.invite.expiresAt.getTime() > Date.now()) return stored;

    this.invites.delete(login);

    return undefined;
  }
}
