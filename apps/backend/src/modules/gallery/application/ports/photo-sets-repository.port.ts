import type {
  NewPhotoSetType,
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import type { PickedGalleryPhotoSourceType } from '~/modules/gallery/domain/types/result-run.type';

export const PHOTO_SETS_REPOSITORY_PORT = Symbol('IPhotoSetsRepositoryPort');

export interface PhotoSetsLimitsType {
  /** Сколько байт могут занимать фото всех наборов вместе. */
  maxTotalBytes: number;
  maxPhotosPerSet: number;
}

/**
 * name-taken — в этой папке галереи уже есть набор с таким названием; prefix-taken — «папку» хранилища
 * уже занял другой набор (переименованный): нужна другая; category-not-found — подкатегорию удалили.
 */
export type CreatePhotoSetResultType =
  PhotoSetRecordType | 'name-taken' | 'prefix-taken' | 'category-not-found';

export type RenamePhotoSetResultType = PhotoSetRecordType | 'set-not-found' | 'name-taken';

export type AddPhotosResultType =
  | { status: 'added'; photos: PhotoRecordType[]; duplicates: NewPhotoType[] }
  | { status: 'set-not-found' }
  | { status: 'set-full' }
  | { status: 'storage-full' };

/**
 * Опись наборов и их фото. Название набора уникально в его папке галереи, «папка» в хранилище — у всех,
 * имя фото — в наборе; всё без учёта регистра. Сами файлы лежат в хранилище (FILE_STORAGE_PORT) —
 * здесь только ключи к ним.
 */
export interface IPhotoSetsRepositoryPort {
  /** Все наборы по названию — с числом фото и объёмом. */
  findAll(): Promise<PhotoSetRecordType[]>;
  findById(id: string): Promise<PhotoSetRecordType | null>;
  /** Созданный набор; занятое название важнее занятой папки — с ним другая папка не поможет. */
  create(set: NewPhotoSetType): Promise<CreatePhotoSetResultType>;
  /**
   * Новое название; папка в хранилище остаётся прежней. Занято — только в той же папке галереи;
   * своё же название в другом регистре — можно.
   */
  rename(id: string, name: string): Promise<RenamePhotoSetResultType>;
  /** Удаляет набор вместе с описью фото; false — набора не было. */
  delete(id: string): Promise<boolean>;
  /** Фото набора по имени файла (сравнение по кодам символов). */
  findPhotos(setId: string): Promise<PhotoRecordType[]>;
  findPhoto(setId: string, photoId: string): Promise<PhotoRecordType | null>;
  /** Фото любого набора по ID — когда набор неизвестен. */
  findPhotoById(photoId: string): Promise<PhotoRecordType | null>;
  findPhotoSourcesByIds(photoIds: readonly string[]): Promise<PickedGalleryPhotoSourceType[]>;
  /**
   * Добавляет фото одной операцией: набор существует, лимит фото в наборе и общий объём
   * (с результатами генераций) не превышены. Фото с уже занятыми именами пропускаются; при превышении лимита — ничего.
   */
  addPhotos(
    setId: string,
    photos: NewPhotoType[],
    limits: PhotoSetsLimitsType,
  ): Promise<AddPhotosResultType>;
  deletePhotos(ids: string[]): Promise<void>;
  /** Сколько байт занимают фото и результаты генераций всех наборов. */
  getUsedBytes(): Promise<number>;
}
