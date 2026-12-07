import type { Readable } from 'node:stream';

export const FILE_STORAGE_PORT = Symbol('IFileStoragePort');

/**
 * Файловое хранилище — S3-совместимый бакет, ключи вида upload/<набор>/<файл>.
 * Опись файлов и объёмы живут в БД, поэтому листинга наружу нет: в S3 он медленный и платный.
 * Ключи собирает вызывающий код из проверенных имён; ошибки — ErrorWithDetails с понятным текстом.
 */
export interface IFileStoragePort {
  /** Заданы ли бакет и ключи. Без них остальные методы отвечают 503. */
  isConfigured(): Promise<boolean>;
  /** Записывает объект целиком; недописанный объект никому не виден. */
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** Содержимое потоком; null — объекта нет. */
  read(key: string): Promise<Readable | null>;
  /** Копия объекта под новым ключом с тем же типом — внутри хранилища, содержимое не проходит через бэкенд. */
  copy(sourceKey: string, targetKey: string): Promise<void>;
  /** Удаляет объекты; отсутствующие пропускаются. */
  delete(keys: string[]): Promise<void>;
  /** Удаляет всё под префиксом — «папку» целиком. */
  deleteByPrefix(prefix: string): Promise<void>;
}
