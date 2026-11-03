import { Injectable } from '@nestjs/common';
import type { IIpFailuresStorePort } from '~/core/auth/application/ports/ip-failures-store.port';
import type { IpFailuresType } from '~/core/auth/domain/types/ip-failures.type';

/**
 * Счётчики в памяти процесса: сбрасываются при рестарте и не делятся между инстансами.
 * В Redis не вынесены намеренно: окно — минуты, рестартом атакующий не управляет, а чтение и запись
 * счётчика здесь идут без I/O — параллельные попытки перебора не потеряют ни одной ошибки.
 */
@Injectable()
export class InMemoryIpFailuresStoreAdapter implements IIpFailuresStorePort {
  private readonly entries = new Map<string, IpFailuresType>();

  async find(ip: string): Promise<IpFailuresType | null> {
    return this.entries.get(ip) ?? null;
  }

  async save(entry: IpFailuresType): Promise<void> {
    this.entries.set(entry.ip, entry);
  }

  async delete(ip: string): Promise<void> {
    this.entries.delete(ip);
  }

  async deleteWhere(predicate: (entry: IpFailuresType) => boolean): Promise<number> {
    let removed = 0;

    for (const [ip, entry] of this.entries) {
      if (!predicate(entry)) continue;

      this.entries.delete(ip);
      removed++;
    }

    return removed;
  }
}
