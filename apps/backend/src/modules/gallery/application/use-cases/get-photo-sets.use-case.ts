import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { PhotoSetsListType } from 'types/gallery';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import {
  toCategory,
  toPhotoSet,
  toStorageUsage,
} from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  CATEGORIES_REPOSITORY_PORT,
  type ICategoriesRepositoryPort,
} from '~/modules/gallery/application/ports/categories-repository.port';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';

/**
 * Вся галерея — она общая для всех вошедших: подкатегории и наборы, из которых фронт строит дерево папок,
 * сколько места занято и готово ли хранилище.
 */
@Injectable()
export class GetPhotoSetsUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(CATEGORIES_REPOSITORY_PORT)
    private readonly categories: ICategoriesRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(user: AuthUserType): Promise<PhotoSetsListType> {
    const [sets, categories, usedBytes, storageConfigured] = await Promise.all([
      this.photoSets.findAll(),
      this.categories.findAll(),
      // считается отдельно: кроме фото наборов место занимают и результаты генераций
      this.photoSets.getUsedBytes(),
      this.storage.isConfigured(),
    ]);

    return {
      items: sets.map((set) => toPhotoSet(set, user)),
      categories: categories.map(toCategory),
      usage: toStorageUsage(usedBytes),
      storageConfigured,
    };
  }
}
