import type { Readable } from 'node:stream';
import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';

/** Файл из хранилища для ответа: имя, тип и размер — из описи, содержимое — потоком. */
export interface StoredFileType {
  file: { name: string; mimeType: string; size: number };
  content: Readable;
}

/** Файл по ID не меняется — браузер берёт повторный просмотр из своего кэша. */
const FILE_CACHE_CONTROL = 'private, max-age=86400, immutable';

/** Имя файла по RFC 5987: кириллицу в заголовке можно передать только так. */
const toDisposition = (type: 'inline' | 'attachment', fileName: string): string =>
  `${type}; filename*=UTF-8''${encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )}`;

/** Файл из хранилища — ответом: тип и размер из описи, содержимое потоком. */
export const toFileResponse = (response: Response, { file, content }: StoredFileType) => {
  // Листают быстро и уходят, не дочитав: поток из S3 закрывается сразу, а не тянется до конца файла
  response.once('close', () => content.destroy());
  // только для успешного ответа: ошибку браузер кэшировать не должен
  response.setHeader('Cache-Control', FILE_CACHE_CONTROL);
  response.vary('Authorization');

  return new StreamableFile(content, {
    type: file.mimeType,
    length: file.size,
    // путь результата «IMG_01/IMG_02.png» — в имени для сохранения только последняя часть
    disposition: toDisposition('inline', file.name.split('/').at(-1)!),
  });
};

/** Файл, который собирается на лету, — для сохранения на диск. size null — размер заранее не известен. */
export interface DownloadFileType {
  file: { name: string; mimeType: string; size: number | null };
  content: Readable;
}

/**
 * Скачивание: каждый раз собирается заново, поэтому без кэша. X-Accel-Buffering — nginx отдаёт поток сразу,
 * а не копит гигабайты во временном файле. Ушёл клиент — поток уничтожает сам Nest.
 */
export const toDownloadResponse = (response: Response, { file, content }: DownloadFileType) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Accel-Buffering', 'no');

  return new StreamableFile(content, {
    type: file.mimeType,
    length: file.size ?? undefined,
    disposition: toDisposition('attachment', file.name),
  });
};
