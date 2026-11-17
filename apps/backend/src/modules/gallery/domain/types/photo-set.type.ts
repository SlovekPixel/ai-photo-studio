import type { ImageMimeType } from 'constants/images';

/** Набор фото: опись — в БД, файлы — в хранилище под storagePrefix. */
export interface PhotoSetRecordType {
  id: string;
  name: string;
  ownerId: string;
  /** Ник на момент создания: пользователя могут удалить, а набор останется. */
  ownerLogin: string;
  /**
   * «Папка» набора в хранилище: upload/<название при создании>. Переименование её не меняет —
   * файлы не переносятся, а идущие генерации не теряют исходники.
   */
  storagePrefix: string;
  createdAt: Date;
  photosCount: number;
  totalBytes: number;
  /** Сколько генераций сохранили результаты в results/ набора. */
  runsCount: number;
}

export type NewPhotoSetType = Pick<
  PhotoSetRecordType,
  'name' | 'ownerId' | 'ownerLogin' | 'storagePrefix'
>;

export interface PhotoRecordType {
  id: string;
  setId: string;
  /** Имя файла с компьютера пользователя без символов, недопустимых в файловых системах. */
  name: string;
  storageKey: string;
  /** Тип по сигнатуре содержимого, а не по расширению. */
  mimeType: ImageMimeType;
  size: number;
  createdAt: Date;
}

export type NewPhotoType = Pick<PhotoRecordType, 'name' | 'storageKey' | 'mimeType' | 'size'>;

/** Файл, присланный в набор: имя с компьютера пользователя и содержимое. */
export interface IncomingPhotoType {
  originalName: string;
  data: Buffer;
}
