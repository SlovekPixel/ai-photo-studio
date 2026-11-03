import type { IArchiveTicketsStorePort } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import type { ArchiveTicketType } from '~/modules/gallery/domain/types/archive-ticket.type';

/**
 * Пропуска на скачивание без Redis — для тестов: та же семантика, что у Redis-адаптера.
 * Срок проверяется при чтении, поэтому работает и с фейковыми таймерами.
 */
export class InMemoryArchiveTicketsStore implements IArchiveTicketsStorePort {
  private readonly tickets = new Map<string, { grant: ArchiveTicketType; expiresAt: number }>();

  async save(ticket: string, grant: ArchiveTicketType, expiresAt: Date): Promise<void> {
    this.tickets.set(ticket, { grant, expiresAt: expiresAt.getTime() });
  }

  async consume(ticket: string): Promise<ArchiveTicketType | null> {
    const stored = this.tickets.get(ticket);
    this.tickets.delete(ticket);

    return stored && stored.expiresAt > Date.now() ? stored.grant : null;
  }
}
