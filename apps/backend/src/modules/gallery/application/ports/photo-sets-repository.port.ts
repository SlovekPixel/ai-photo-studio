import type {
  NewPhotoSetType,
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';

export const PHOTO_SETS_REPOSITORY_PORT = Symbol('IPhotoSetsRepositoryPort');

export interface PhotoSetsLimitsType {
  /** Сколько байт могут занимать фото всех наборов вместе. */
  maxTotalBytes: number;
  maxPhotosPerSet: number;
}

export type AddPhotosResultType =
  | { status: 'added'; photos: PhotoRecordType[]; duplicates: NewPhotoType[] }
  | { status: 'set-not-found' }
  | { status: 'set-full' }
  | { status: 'storage-full' };

/**
 * Опись наборов и их фото. Названия наборов и имена фото в наборе уникальны без учёта регистра.
 * Сами файлы лежат в хранилище (FILE_STORAGE_PORT) — здесь только ключи к ним.
 */
export interface IPhotoSetsRepositoryPort {
  /** Все наборы по названию — с числом фото и объёмом. */
  findAll(): Promise<PhotoSetRecordType[]>;
  findById(id: string): Promise<PhotoSetRecordType | null>;
  /** Созданный набор или null, если название занято. */
  create(set: NewPhotoSetType): Promise<PhotoSetRecordType | null>;
  /** Удаляет набор вместе с описью фото; false — набора не было. */
  delete(id: string): Promise<boolean>;
  /** Фото набора по имени файла (сравнение по кодам символов). */
  findPhotos(setId: string): Promise<PhotoRecordType[]>;
  findPhoto(setId: string, photoId: string): Promise<PhotoRecordType | null>;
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
