import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { PhotoDeletionResultType } from 'types/gallery';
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
import { canManagePhotoSet } from '~/modules/gallery/domain/rules/photo-set-access.rule';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

export interface DeletedPhotoType {
  /** Удалённое фото — для журнала. */
  photo: PhotoRecordType;
  result: PhotoDeletionResultType;
}

/** Одно фото из набора — файл и опись; место в хранилище освобождается. Удаляют автор набора и администратор. */
@Injectable()
export class DeletePhotoUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(setId: string, photoId: string, user: AuthUserType): Promise<DeletedPhotoType> {
    const [set, photo] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.findPhoto(setId, photoId),
    ]);
    if (!set) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManagePhotoSet(user, set)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);
    if (!photo) throw new NotFoundException(GALLERY_MESSAGES.photoNotFound);

    // Сначала файл: если хранилище подведёт, фото останется в наборе и удаление можно повторить
    await this.storage.delete([photo.storageKey]);
    await this.photoSets.deletePhotos([photo.id]);

    const [current, usedBytes] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.getUsedBytes(),
    ]);
    if (!current) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);

    return { photo, result: { set: toPhotoSet(current, user), usage: toStorageUsage(usedBytes) } };
  }
}
