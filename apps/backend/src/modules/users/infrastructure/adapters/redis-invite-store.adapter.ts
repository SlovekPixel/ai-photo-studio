import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';
import type {
  IInviteStorePort,
  InviteCreateResultType,
} from '~/modules/users/application/ports/invite-store.port';
import { normalizeLogin } from '~/modules/users/domain/rules/login.rule';
import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';
import { hashSecret } from '~/shared/utils/hash-secret';

/** Все ссылки — один хэш, поле — ник в нижнем регистре. */
const INVITES_KEY = 'invites';

const storedInviteSchema = z.object({
  login: z.string(),
  description: z.string(),
  /** epoch ms */
  createdAt: z.number(),
  /** epoch ms */
  expiresAt: z.number(),
  tokenHash: z.string(),
});

type StoredInviteType = z.infer<typeof storedInviteSchema>;

const parseInvite = (raw: string | null): StoredInviteType | null => {
  if (raw === null) return null;

  try {
    const result = storedInviteSchema.safeParse(JSON.parse(raw));

    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

const toInviteRecord = ({
  login,
  description,
  createdAt,
  expiresAt,
}: StoredInviteType): InviteRecordType => ({
  login,
  description,
  createdAt: new Date(createdAt),
  expiresAt: new Date(expiresAt),
});

// Скрипты обходят хэш целиком — ссылок единицы — и попутно удаляют истёкшие. KEYS[1] — хэш ссылок
const LIVE_INVITE_LUA = `
local function live(field, raw, now)
  local ok, invite = pcall(cjson.decode, raw)
  if ok and type(invite) == 'table' and type(invite.expiresAt) == 'number' and invite.expiresAt > now then
    return invite
  end
  redis.call('HDEL', KEYS[1], field)
  return nil
end`;

// ARGV: ник, запись, TTL записи в мс, сейчас (epoch ms), maxActive
const CREATE_SCRIPT = `${LIVE_INVITE_LUA}
local active = 0
local entries = redis.call('HGETALL', KEYS[1])
for i = 1, #entries, 2 do
  if live(entries[i], entries[i + 1], tonumber(ARGV[4])) then
    if entries[i] == ARGV[1] then return 'login-taken' end
    active = active + 1
  end
end
if active >= tonumber(ARGV[5]) then return 'limit-reached' end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
-- хэш исчезает вместе с последней ссылкой: его TTL только растёт
if redis.call('PTTL', KEYS[1]) < tonumber(ARGV[3]) then redis.call('PEXPIRE', KEYS[1], ARGV[3]) end
return 'created'`;

// ARGV: хэш токена, сейчас (epoch ms)
const CONSUME_SCRIPT = `${LIVE_INVITE_LUA}
local entries = redis.call('HGETALL', KEYS[1])
for i = 1, #entries, 2 do
  local invite = live(entries[i], entries[i + 1], tonumber(ARGV[2]))
  if invite and invite.tokenHash == ARGV[1] then
    redis.call('HDEL', KEYS[1], entries[i])
    return entries[i + 1]
  end
end
return false`;

// ARGV: ник, сейчас (epoch ms)
const REVOKE_SCRIPT = `${LIVE_INVITE_LUA}
local raw = redis.call('HGET', KEYS[1], ARGV[1])
if not raw or not live(ARGV[1], raw, tonumber(ARGV[2])) then return 0 end
redis.call('HDEL', KEYS[1], ARGV[1])
return 1`;

/**
 * Ссылки-приглашения в Redis: ссылка, которую администратор уже отправил, переживает рестарт бэкенда.
 * Ссылок одновременно единицы, поэтому все они — в одном хэше: лимит и уникальность ника
 * проверяются одним Lua-скриптом, который Redis выполняет целиком. Срок сверяется при каждом чтении.
 */
@Injectable()
export class RedisInviteStoreAdapter implements IInviteStorePort {
  constructor(private readonly connection: RedisConnection) {}

  async create(
    invite: InviteRecordType,
    token: string,
    maxActive: number,
  ): Promise<InviteCreateResultType> {
    const now = Date.now();
    const stored: StoredInviteType = {
      login: invite.login,
      description: invite.description,
      createdAt: invite.createdAt.getTime(),
      expiresAt: invite.expiresAt.getTime(),
      // хранится только хэш: сам токен видит один раз администратор, дальше — только владелец ссылки
      tokenHash: hashSecret(token),
    };

    return this.connection.run(
      (redis) =>
        redis.eval(
          CREATE_SCRIPT,
          1,
          INVITES_KEY,
          normalizeLogin(invite.login),
          JSON.stringify(stored),
          Math.max(1, stored.expiresAt - now),
          now,
          maxActive,
        ) as Promise<InviteCreateResultType>,
    );
  }

  async findAll(): Promise<InviteRecordType[]> {
    return (await this.findAllActive())
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(toInviteRecord);
  }

  async findByToken(token: string): Promise<InviteRecordType | null> {
    const tokenHash = hashSecret(token);
    const found = (await this.findAllActive()).find((stored) => stored.tokenHash === tokenHash);

    return found ? toInviteRecord(found) : null;
  }

  async consume(token: string): Promise<InviteRecordType | null> {
    const raw = await this.connection.run(
      (redis) =>
        redis.eval(CONSUME_SCRIPT, 1, INVITES_KEY, hashSecret(token), Date.now()) as Promise<
          string | null
        >,
    );
    const stored = parseInvite(raw);

    return stored ? toInviteRecord(stored) : null;
  }

  async revoke(login: string): Promise<boolean> {
    const revoked = await this.connection.run((redis) =>
      redis.eval(REVOKE_SCRIPT, 1, INVITES_KEY, normalizeLogin(login), Date.now()),
    );

    return revoked === 1;
  }

  private async findAllActive(): Promise<StoredInviteType[]> {
    const now = Date.now();
    const raws = await this.connection.run((redis) => redis.hvals(INVITES_KEY));

    return raws.flatMap((raw) => {
      const stored = parseInvite(raw);

      return stored && stored.expiresAt > now ? [stored] : [];
    });
  }
}
