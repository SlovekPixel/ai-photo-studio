import type { ArchiveTicketType } from '~/modules/gallery/domain/types/archive-ticket.type';

export const ARCHIVE_TICKETS_STORE_PORT = Symbol('IArchiveTicketsStorePort');

/**
 * Одноразовые пропуска на скачивание архива. Браузер качает файл по обычной ссылке — заголовок
 * с access-токеном к ней не приложить, поэтому ссылка несёт пропуск. В expiresAt хранилище забывает его само.
 */
export interface IArchiveTicketsStorePort {
  save(ticket: string, grant: ArchiveTicketType, expiresAt: Date): Promise<void>;
  /** Забирает пропуск: по тому же токену второй раз уже ничего не вернётся. */
  consume(ticket: string): Promise<ArchiveTicketType | null>;
}
