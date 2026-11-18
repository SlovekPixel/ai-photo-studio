import { Inject, Injectable } from '@nestjs/common';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

export type GalleryPhotoType = Pick<
  PhotoRecordType,
  'id' | 'name' | 'storageKey' | 'mimeType' | 'size'
>;

/**
 * Фото галереи по ID — изображение формы генерации, взятое из галереи вместо файла с компьютера
 * (нужен modules/generations). null — фото уже удалили.
 */
@Injectable()
export class GetGalleryPhotoUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute(photoId: string): Promise<GalleryPhotoType | null> {
    const photo = await this.photoSets.findPhotoById(photoId);
    if (!photo) return null;

    const { id, name, storageKey, mimeType, size } = photo;

    return { id, name, storageKey, mimeType, size };
  }
}
