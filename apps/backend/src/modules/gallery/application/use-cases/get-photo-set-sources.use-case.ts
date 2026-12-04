import { Inject, Injectable } from '@nestjs/common';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  toPhotoSetLabel,
  toPhotoSetPath,
} from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type {
  PickedGalleryPhotoSourceType,
  PhotoSetSourcesType,
} from '~/modules/gallery/domain/types/result-run.type';

/** Фото набора как исходники генерации (нужен modules/generations). null — набора нет. */
@Injectable()
export class GetPhotoSetSourcesUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute(setId: string): Promise<PhotoSetSourcesType | null> {
    const [set, photos] = await Promise.all([
      this.findSet(setId),
      this.photoSets.findPhotos(setId),
    ]);
    if (!set) return null;

    return {
      ...set,
      photos: photos.map(({ id, name, storageKey, mimeType }) => ({
        id,
        name,
        storageKey,
        mimeType,
      })),
    };
  }

  async findSet(
    setId: string,
  ): Promise<Pick<PhotoSetSourcesType, 'id' | 'name' | 'sourceFolder' | 'section'> | null> {
    const set = await this.photoSets.findById(setId);
    return set
      ? {
          id: set.id,
          section: set.section,
          name: toPhotoSetLabel(set),
          sourceFolder: set.isUpscaleUpload ? undefined : toPhotoSetPath(set).join('/'),
        }
      : null;
  }

  findPickedPhotos(photoIds: readonly string[]): Promise<PickedGalleryPhotoSourceType[]> {
    return this.photoSets.findPhotoSourcesByIds(photoIds);
  }
}
