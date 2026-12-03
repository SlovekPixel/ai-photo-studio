import type { IYandexDiskPort } from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import { createNameAllocator } from '~/modules/yandex-disk/domain/rules/disk-path.rule';

/** Повтор действия с Диском после сбоя, который проходит сам. */
export type DiskRetryType = <T>(action: () => Promise<T>) => Promise<T>;

const parentOf = (path: string): string | null => {
  const slash = path.lastIndexOf('/');

  return slash === -1 ? null : path.slice(0, slash);
};

/**
 * Папки одной выгрузки на Диске: каждая создаётся (вместе с папками над ней) и читается один раз.
 * Занятые имена — общие для всех фото выгрузки: взятое одним фото другое уже не возьмёт.
 */
export class DiskFolders {
  private readonly created = new Map<string, Promise<void>>();
  private readonly names = new Map<string, Promise<ReturnType<typeof createNameAllocator>>>();

  constructor(
    private readonly disk: IYandexDiskPort,
    private readonly retry: DiskRetryType,
    private readonly signal: AbortSignal,
  ) {}

  /** Создаёт папку и возвращает общую для её файлов функцию выбора свободного имени. */
  nameAllocator(path: string) {
    let names = this.names.get(path);
    if (!names) {
      names = this.readNames(path);
      this.names.set(path, names);
    }

    return names;
  }

  private ensure(path: string): Promise<void> {
    let created = this.created.get(path);
    if (!created) {
      created = this.create(path);
      this.created.set(path, created);
    }

    return created;
  }

  private async create(path: string): Promise<void> {
    const parent = parentOf(path);
    if (parent) await this.ensure(parent);

    await this.retry(() => this.disk.createFolder(path, this.signal));
  }

  private async readNames(path: string) {
    await this.ensure(path);
    const names = await this.retry(() => this.disk.listNames(path, this.signal));

    return createNameAllocator(names ?? []);
  }
}
