import type { Readable } from 'node:stream';

export const ZIP_ARCHIVE_PORT = Symbol('IZipArchivePort');

export interface ArchiveEntryType {
  /** Путь внутри архива: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png». */
  path: string;
  /** Размер из описи. Файл другого размера обрывает архив: битый архив не уйдёт за целый. */
  size: number;
  modifiedAt: Date;
  /** Открывает содержимое, когда до файла дошла очередь. */
  open: () => Promise<Readable>;
}

export interface ZipArchiveType {
  content: Readable;
  /** Точный размер архива в байтах; null — заранее не узнать. */
  size: number | null;
}

/**
 * ZIP, который собирается на лету: файлы читаются по одному и сразу уходят дальше, в память архив не копится.
 * Не открылся первый файл — create отклоняется до ответа; дальше любой сбой обрывает поток архива.
 */
export interface IZipArchivePort {
  create(entries: readonly ArchiveEntryType[]): Promise<ZipArchiveType>;
}
