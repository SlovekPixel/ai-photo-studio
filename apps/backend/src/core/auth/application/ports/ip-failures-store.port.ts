import type { IpFailuresType } from '~/core/auth/domain/types/ip-failures.type';

export const IP_FAILURES_STORE_PORT = Symbol('IIpFailuresStorePort');

/**
 * Счётчики неудачных попыток по IP. Интерфейс асинхронный, но find → save не атомарны:
 * хранилище с I/O (Redis) потребует атомарного учёта ошибки, иначе параллельные попытки потеряются.
 */
export interface IIpFailuresStorePort {
  find(ip: string): Promise<IpFailuresType | null>;
  save(entry: IpFailuresType): Promise<void>;
  delete(ip: string): Promise<void>;
  /** Удаляет подходящие под условие записи и возвращает их количество. */
  deleteWhere(predicate: (entry: IpFailuresType) => boolean): Promise<number>;
}
