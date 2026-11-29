import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { DeletePhotosType, PhotoDeletionResultType } from 'types/gallery';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  toPhotoSet,
  toStorageUsage,
} from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  canManageGallery,
  isLibraryPhotoSet,
} from '~/modules/gallery/domain/rules/photo-set-access.rule';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

export interface DeletedPhotosType {
  /** Для журнала: что удалено. */
  photos: PhotoRecordType[];
  result: PhotoDeletionResultType;
}

/**
 * Отобранные фото набора — файлы и опись; место в хранилище освобождается. Фото, которых уже нет,
 * пропускаются: их могли удалить в соседней вкладке. Только администратор.
 */
@Injectable()
export class DeletePhotosUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(
    setId: string,
    { photoIds }: DeletePhotosType,
    user: AuthUserType,
  ): Promise<DeletedPhotosType> {
    const [set, setPhotos] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.findPhotos(setId),
    ]);
    if (!set || !isLibraryPhotoSet(set)) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);

    const ids = new Set(photoIds);
    const photos = setPhotos.filter(({ id }) => ids.has(id));

    // Сначала файлы: если хранилище подведёт, фото останутся в наборе и удаление можно повторить
    await this.storage.delete(photos.map(({ storageKey }) => storageKey));
    await this.photoSets.deletePhotos(photos.map(({ id }) => id));

    const [current, usedBytes] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.getUsedBytes(),
    ]);
    if (!current) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);

    return {
      photos,
      result: { set: toPhotoSet(current, user), usage: toStorageUsage(usedBytes) },
    };
  }
}
