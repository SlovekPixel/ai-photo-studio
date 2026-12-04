import type { GallerySectionName } from 'constants/gallery';
import type { GenerationWorkflowName } from 'constants/generations';
import type { ImageMimeType } from 'constants/images';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

/** Генерация, сохранившая результаты в набор: папка upload/<набор>/results/<folder>. */
export interface ResultRunRecordType {
  /** ID генерации: по нему фронт открывает её результаты. */
  id: string;
  /** Название генерации; null — у генераций, запущенных до появления названий. */
  name: string | null;
  setId: string;
  folder: string;
  /** Где лежат файлы: upload/<набор>/results/<folder>. */
  storagePrefix: string;
  workflow: GenerationWorkflowName;
  /** Кто запустил генерацию: удалить её могут он и администратор. */
  ownerId: string;
  ownerLogin: string;
  createdAt: Date;
  /** Результаты, без изображений формы запуска. */
  filesCount: number;
  totalBytes: number;
}

export type NewResultRunType = Pick<
  ResultRunRecordType,
  | 'id'
  | 'name'
  | 'setId'
  | 'folder'
  | 'storagePrefix'
  | 'workflow'
  | 'ownerId'
  | 'ownerLogin'
  | 'createdAt'
>;

export interface ResultFileRecordType {
  /** Папка исходника в Библиотеке на момент генерации. */
  sourceFolder?: string;
  /** Папка фото второго набора в адаптиве. */
  adaptiveSourceFolder?: string;
  id: string;
  runId: string;
  /** Путь внутри папки генерации: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png». */
  name: string;
  storageKey: string;
  mimeType: ImageMimeType;
  size: number;
  createdAt: Date;
}

export type NewResultFileType = Pick<
  ResultFileRecordType,
  'name' | 'storageKey' | 'mimeType' | 'size' | 'sourceFolder' | 'adaptiveSourceFolder'
>;

/**
 * Изображение формы запуска — файл папки генерации, но не результат: в галерее его нет,
 * место в хранилище оно занимает. Лежит под generations/<ID генерации>/, а не в папке набора.
 */
export type NewRunInputType = NewResultFileType;

/** Исходники набора для генерации: имена фото и ключи в хранилище. */
export interface PhotoSetSourcesType {
  section: GallerySectionName;
  sourceFolder?: string;
  id: string;
  name: string;
  photos: Pick<PhotoRecordType, 'id' | 'name' | 'storageKey' | 'mimeType'>[];
}

export type GalleryPhotoSourceType = PhotoSetSourcesType['photos'][number] & {
  setId: string;
  setName: string;
  sourceFolder?: string;
};

export type PickedGalleryPhotoSourceType = GalleryPhotoSourceType & {
  section: GallerySectionName;
};
