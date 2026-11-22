import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';
import type { IArchiveTicketsStorePort } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import type { ArchiveTicketType } from '~/modules/gallery/domain/types/archive-ticket.type';
import { hashSecret } from '~/shared/utils/hash-secret';

// ссылка с пропуском попадает в журнал nginx и историю загрузок — в Redis лежит только хэш
const ticketKey = (ticket: string) => `archive-ticket:${hashSecret(ticket)}`;

const runTicketSchema = z.object({
  // пропуска, выданные до архивов из разных генераций, — на генерацию
  scope: z.literal('run').default('run'),
  setId: z.string(),
  runId: z.string(),
  login: z.string(),
  // пропуска, выданные до выбора результатов, — на весь архив
  fileIds: z.array(z.string()).nullable().default(null),
});

const filesTicketSchema = z.object({
  scope: z.literal('files'),
  login: z.string(),
  fileIds: z.array(z.string()),
});

const logoRunTicketSchema = z.object({
  scope: z.literal('logo-run'),
  runId: z.string(),
  login: z.string(),
  fileIds: z.array(z.string()).nullable(),
});

const storedTicketSchema = z.union([
  filesTicketSchema,
  logoRunTicketSchema,
  runTicketSchema,
]) satisfies z.ZodType<ArchiveTicketType, unknown>;

const parseTicket = (raw: string | null): ArchiveTicketType | null => {
  if (raw === null) return null;

  try {
    const result = storedTicketSchema.safeParse(JSON.parse(raw));

    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

/** Пропуска в Redis: срок — TTL ключа, GETDEL забирает пропуск одной командой — из двух скачиваний пройдёт одно. */
@Injectable()
export class RedisArchiveTicketsStoreAdapter implements IArchiveTicketsStorePort {
  constructor(private readonly connection: RedisConnection) {}

  async save(ticket: string, grant: ArchiveTicketType, expiresAt: Date): Promise<void> {
    // TTL относительный: часы бэкенда и Redis могут расходиться
    const ttlMs = Math.max(1, expiresAt.getTime() - Date.now());

    await this.connection.run((redis) =>
      redis.set(ticketKey(ticket), JSON.stringify(grant), 'PX', ttlMs),
    );
  }

  async consume(ticket: string): Promise<ArchiveTicketType | null> {
    return parseTicket(await this.connection.run((redis) => redis.getdel(ticketKey(ticket))));
  }
}
