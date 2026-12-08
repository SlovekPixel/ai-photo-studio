import { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { StorageActivityService } from '~/core/storage/application/services/storage-activity.service';
import type { StoredFileType } from '~/shared/http/file-response';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';
import { createLimiter } from '~/shared/utils/limiter';

type PhotoFileType = StoredFileType['file'] & { storageKey: string };
type PreviewType = { data: Buffer; mimeType: string };

const PREVIEW_EDGE = 480;
const MAX_SOURCE_BYTES = 24 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 48_000_000;
const MAX_CACHE_BYTES = 24 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 1024;
const MAX_PENDING = 80;

/** Формирует миниатюры по запросу, после проверки доступа к записи фотографии. */
@Injectable()
export class PhotoFileService {
  private readonly cache = new Map<string, PreviewType>();
  private readonly pending = new Map<string, Promise<PreviewType | null | undefined>>();
  private readonly limit = createLimiter(2);
  private cacheBytes = 0;

  constructor(
    @Inject(FILE_STORAGE_PORT) private readonly storage: IFileStoragePort,
    private readonly activity: StorageActivityService,
  ) {}

  async read(file: PhotoFileType, preview: boolean): Promise<StoredFileType | null> {
    if (preview && file.size <= MAX_SOURCE_BYTES) {
      const variant = await this.preview(file);
      if (variant === null) return null;
      if (variant)
        return {
          file: { ...file, mimeType: variant.mimeType, size: variant.data.length },
          content: Readable.from(variant.data),
        };
    }

    const content = await this.storage.read(file.storageKey);
    return content ? { file, content } : null;
  }

  private preview(file: PhotoFileType): Promise<PreviewType | null | undefined> {
    const key = `${this.activity.storageRevision}:${file.storageKey}`;
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return Promise.resolve(cached);
    }

    const ongoing = this.pending.get(key);
    if (ongoing) return ongoing;
    if (this.pending.size >= MAX_PENDING) return Promise.resolve(undefined);

    const task = this.limit(() => this.createPreview(file))
      .then((preview) => {
        if (preview?.mimeType === 'image/webp' && preview.data.length < file.size)
          this.cachePreview(key, preview);
        return preview;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  private async createPreview(file: PhotoFileType): Promise<PreviewType | null | undefined> {
    const content = await this.storage.read(file.storageKey);
    if (!content) return null;

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of content) {
      size += chunk.length;
      if (size > MAX_SOURCE_BYTES) return undefined;
      chunks.push(chunk);
    }
    const original = Buffer.concat(chunks, size);
    const fallback = { data: original, mimeType: file.mimeType };
    if (!detectImageMimeType(original)) return fallback;

    try {
      const data = await sharp(original, { limitInputPixels: MAX_SOURCE_PIXELS })
        .autoOrient()
        .resize(PREVIEW_EDGE, PREVIEW_EDGE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 76 })
        .toBuffer();
      return data.length < original.length ? { data, mimeType: 'image/webp' } : fallback;
    } catch {
      // Превью необязательно: формат или размер оригинала могут не поддерживаться декодером.
      return fallback;
    }
  }

  private cachePreview(key: string, preview: PreviewType): void {
    this.cache.set(key, preview);
    this.cacheBytes += preview.data.length;
    while (this.cacheBytes > MAX_CACHE_BYTES || this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.entries().next().value;
      if (!oldest) return;
      this.cache.delete(oldest[0]);
      this.cacheBytes -= oldest[1].data.length;
    }
  }
}
