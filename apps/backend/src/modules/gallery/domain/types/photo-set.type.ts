import type { GallerySectionName, WbFolderName } from 'constants/gallery';
import type { ImageMimeType } from 'constants/images';

/** Где лежит набор: раздел, подкатегория и у контента WB — папка «Воронки» или «Обложки». */
export interface PhotoSetLocationType {
  section: GallerySectionName;
  categoryId: string;
  wbFolder: WbFolderName | null;
}

/** Набор фото — артикул или папка контента WB: опись — в БД, файлы — в хранилище под storagePrefix. */
export interface PhotoSetRecordType extends PhotoSetLocationType {
  id: string;
  isUpscaleUpload?: true;
  name: string;
  /** Название подкатегории сейчас — для пути в галерее. */
  categoryName: string;
  ownerId: string;
  /** Ник на момент создания: пользователя могут удалить, а набор останется. */
  ownerLogin: string;
  /**
   * «Папка» набора в хранилище: <раздел>/<подкатегория>/[<папка WB>/]<название> на момент создания.
   * Переименования её не меняют — файлы не переносятся, а идущие генерации не теряют исходники.
   */
  storagePrefix: string;
  createdAt: Date;
  photosCount: number;
  totalBytes: number;
  /** Сколько генераций сохранили результаты в results/ набора. */
  runsCount: number;
}

export type NewPhotoSetType = PhotoSetLocationType &
  Pick<PhotoSetRecordType, 'name' | 'ownerId' | 'ownerLogin' | 'storagePrefix' | 'isUpscaleUpload'>;

/** Подкатегория галереи — общая для обоих разделов. */
export interface CategoryRecordType {
  id: string;
  name: string;
  createdAt: Date;
  /** Сколько в ней наборов в обоих разделах: подкатегорию с наборами не удалить. */
  setsCount: number;
}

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
