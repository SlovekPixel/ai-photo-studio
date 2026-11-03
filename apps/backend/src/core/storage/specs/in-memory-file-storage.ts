import { Readable } from 'node:stream';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';

/** Хранилище в памяти для тестов use-case'ов: тот же контракт, что у S3-адаптера. */
export class InMemoryFileStorage implements IFileStoragePort {
  readonly objects = new Map<string, { data: Buffer; contentType: string }>();
  configured = true;

  async isConfigured(): Promise<boolean> {
    return this.configured;
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { data, contentType });
  }

  async read(key: string): Promise<Readable | null> {
    const object = this.objects.get(key);

    return object ? Readable.from([object.data]) : null;
  }

  async copy(sourceKey: string, targetKey: string): Promise<void> {
    const object = this.objects.get(sourceKey);
    if (!object) throw new Error(`Нет объекта ${sourceKey}`);

    this.objects.set(targetKey, {
      data: Buffer.from(object.data),
      contentType: object.contentType,
    });
  }

  async delete(keys: string[]): Promise<void> {
    for (const key of keys) this.objects.delete(key);
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    for (const key of [...this.objects.keys()])
      if (key.startsWith(`${prefix}/`)) this.objects.delete(key);
  }

  keys(): string[] {
    return [...this.objects.keys()].sort();
  }
}
