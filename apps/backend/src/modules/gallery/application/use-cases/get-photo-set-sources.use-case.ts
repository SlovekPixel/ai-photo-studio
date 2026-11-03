import { Inject, Injectable } from '@nestjs/common';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { PhotoSetSourcesType } from '~/modules/gallery/domain/types/result-run.type';

/** Фото набора как исходники генерации (нужен modules/generations). null — набора нет. */
@Injectable()
export class GetPhotoSetSourcesUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute(setId: string): Promise<PhotoSetSourcesType | null> {
    const [set, photos] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.findPhotos(setId),
    ]);
    if (!set) return null;

    return {
      id: set.id,
      name: set.name,
      photos: photos.map(({ id, name, storageKey, mimeType }) => ({
        id,
        name,
        storageKey,
        mimeType,
      })),
    };
  }
}
