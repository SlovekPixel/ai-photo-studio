import { buffer } from 'node:stream/consumers';
import { crc32 } from 'node:zlib';
import { type Entry, fromBuffer } from 'yauzl';

export interface UnzippedFileType {
  name: string;
  data: Buffer;
  modifiedAt: Date;
}

/**
 * Распаковывает ZIP в память — для проверок в тестах. yauzl сверяет структуру и размеры,
 * CRC32 он не проверяет — сверяем сами: битое содержимое не пройдёт за целое.
 */
export const readZip = (zip: Buffer): Promise<UnzippedFileType[]> =>
  new Promise((resolve, reject) => {
    fromBuffer(zip, { lazyEntries: true }, (openError, zipFile) => {
      if (openError) return reject(openError);

      const files: UnzippedFileType[] = [];

      zipFile.on('entry', (entry: Entry) => {
        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);

          buffer(stream).then((data) => {
            if (crc32(data) !== entry.crc32)
              return reject(new Error(`CRC32 не сходится: ${entry.fileName}`));

            files.push({ name: entry.fileName, data, modifiedAt: entry.getLastModDate() });
            zipFile.readEntry();
          }, reject);
        });
      });
      zipFile.once('end', () => resolve(files));
      zipFile.once('error', reject);
      zipFile.readEntry();
    });
  });
