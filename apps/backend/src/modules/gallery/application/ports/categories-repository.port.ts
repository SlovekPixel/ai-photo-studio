import type { CategoryRecordType } from '~/modules/gallery/domain/types/photo-set.type';

export const CATEGORIES_REPOSITORY_PORT = Symbol('ICategoriesRepositoryPort');

export type SaveCategoryResultType = CategoryRecordType | 'name-taken' | 'not-found';

export type DeleteCategoryResultType = 'deleted' | 'not-found' | 'not-empty';

/** Подкатегории галереи — общие для обоих разделов. Названия уникальны без учёта регистра. */
export interface ICategoriesRepositoryPort {
  /** По названию — с числом наборов. */
  findAll(): Promise<CategoryRecordType[]>;
  findById(id: string): Promise<CategoryRecordType | null>;
  create(name: string): Promise<Exclude<SaveCategoryResultType, 'not-found'>>;
  /** Новое название; своё же в другом регистре — можно. Папки наборов в хранилище не меняются. */
  rename(id: string, name: string): Promise<SaveCategoryResultType>;
  /** Только пустую: подкатегория с наборами остаётся. */
  delete(id: string): Promise<DeleteCategoryResultType>;
}
