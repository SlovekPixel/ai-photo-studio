import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { ZipFile } from 'yazl';
import type {
  ArchiveEntryType,
  IZipArchivePort,
  ZipArchiveType,
} from '~/modules/gallery/application/ports/zip-archive.port';

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

/**
 * ZIP через yazl. Без сжатия — фото уже сжаты, а размер архива так известен заранее,
 * и браузер показывает честный прогресс скачивания. Больше 4 ГБ или 65 535 файлов — ZIP64, его yazl включает сам.
 */
@Injectable()
export class YazlZipArchiveAdapter implements IZipArchivePort {
  async create(entries: readonly ArchiveEntryType[]): Promise<ZipArchiveType> {
    // yazl начинает читать первый файл сразу. Открытый заранее, он превращает недоступное хранилище
    // в обычный ответ с ошибкой, а не в оборванное скачивание
    const first = entries[0] ? await entries[0].open() : null;
    const zip = new ZipFile();
    const content = zip.outputStream as Readable;
    let current: Readable | null = first;

    const fail = (error: unknown) => content.destroy(toError(error));

    // до того как поток заберёт ответ, ошибка не должна уронить процесс — Nest увидит её в content.errored
    content.on('error', () => undefined);
    // клиент ушёл или архив оборвался: читаемый сейчас файл закрывается, следующие не открываются
    content.once('close', () => current?.destroy());
    // в том числе файл другого размера, чем в описи
    zip.on('error', fail);

    entries.forEach((entry, index) => {
      const options = { compress: false, size: entry.size, mtime: entry.modifiedAt };

      zip.addReadStreamLazy(entry.path, options, (callback) => {
        if (content.destroyed) return;

        (index === 0 && first ? Promise.resolve(first) : entry.open()).then((stream) => {
          if (content.destroyed) {
            stream.destroy();
            return;
          }

          current = stream;
          // yazl читает файл через pipe, а pipe ошибок не передаёт: обрыв чтения — обрыв архива
          stream.once('error', fail);
          callback(null, stream);
        }, fail);
      });
    });

    // колбэк получает размер, хотя @types/yazl его не описывают; при compress: false и известных размерах он точный
    const size = await new Promise<number>((resolve) => zip.end(undefined, resolve as () => void));

    return { content, size: size >= 0 ? size : null };
  }
}
