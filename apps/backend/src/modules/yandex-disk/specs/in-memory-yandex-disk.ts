import { createDiskError } from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import type {
  DiskUploadResultType,
  IYandexDiskPort,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import type { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';

const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/**
 * Яндекс Диск в памяти — для тестов выгрузки без HTTP. Пути — от корня Диска.
 * failUpload — ошибка вместо загрузки пути; attempt — какая это по счёту попытка для пути, с 1.
 */
export class InMemoryYandexDisk implements IYandexDiskPort {
  readonly files = new Map<string, Buffer>();
  readonly folders = new Set<string>();
  readonly uploadAttempts = new Map<string, number>();
  configured = true;
  failUpload: (path: string, attempt: number) => DiskError | null = () => null;

  /** Какие токены Диск принимает — для проверки перед сохранением в «Настройках». */
  readonly validTokens = new Set(['valid-token']);

  async isConfigured(): Promise<boolean> {
    return this.configured;
  }

  async verifyToken(token: string): Promise<void> {
    if (!this.validTokens.has(token)) throw createDiskError('token-invalid', 'HTTP 401');
  }

  async createFolder(path: string): Promise<void> {
    this.assertConfigured();
    const parent = parentOf(path);
    if (parent && !this.folders.has(parent))
      throw createDiskError('request-failed', `Нет папки «${parent}»`);

    this.folders.add(path);
  }

  async listNames(path: string): Promise<string[] | null> {
    this.assertConfigured();
    if (!this.folders.has(path)) return null;

    return [...this.folders, ...this.files.keys()]
      .filter((item) => parentOf(item) === path)
      .map((item) => item.slice(path.length + 1));
  }

  async upload(path: string, content: Buffer): Promise<DiskUploadResultType> {
    this.assertConfigured();
    const attempt = (this.uploadAttempts.get(path) ?? 0) + 1;
    this.uploadAttempts.set(path, attempt);

    const failure = this.failUpload(path, attempt);
    if (failure) throw failure;
    if (!this.folders.has(parentOf(path)))
      throw createDiskError('request-failed', `Нет папки «${parentOf(path)}»`);
    if (this.files.has(path)) return 'exists';

    this.files.set(path, content);

    return 'uploaded';
  }

  private assertConfigured(): void {
    if (!this.configured) throw createDiskError('token-missing');
  }
}
