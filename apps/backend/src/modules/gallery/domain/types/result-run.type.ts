import type { GenerationWorkflowName } from 'constants/generations';
import type { ImageMimeType } from 'constants/images';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

/** Генерация, сохранившая результаты в набор: папка upload/<набор>/results/<folder>. */
export interface ResultRunRecordType {
  /** ID генерации: по нему фронт открывает её результаты. */
  id: string;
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
  'id' | 'setId' | 'folder' | 'storagePrefix' | 'workflow' | 'ownerId' | 'ownerLogin' | 'createdAt'
>;

export interface ResultFileRecordType {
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
  'name' | 'storageKey' | 'mimeType' | 'size'
>;

/**
 * Изображение формы запуска — файл папки генерации, но не результат: в галерее его нет,
 * место в хранилище оно занимает. Лежит под generations/<ID генерации>/, а не в папке набора.
 */
export type NewRunInputType = NewResultFileType;

/** Результат генерации как исходник правки: где он лежит и какие имена в его папке уже заняты. */
export interface ResultFileSourceType {
  set: { id: string; name: string };
  run: Pick<ResultRunRecordType, 'id' | 'folder'>;
  file: Pick<ResultFileRecordType, 'id' | 'name' | 'storageKey' | 'mimeType'>;
  /** Пути всех результатов папки: правка ляжет туда же под свободным именем. */
  takenNames: string[];
}

/** Исходники набора для генерации: имена фото и ключи в хранилище. */
export interface PhotoSetSourcesType {
  id: string;
  name: string;
  photos: Pick<PhotoRecordType, 'id' | 'name' | 'storageKey' | 'mimeType'>[];
}
