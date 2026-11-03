import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { CopyPhotosType, PhotosUploadResultType, RejectedPhotoType } from 'types/gallery';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import {
  GALLERY_MESSAGES,
  PHOTO_REJECT_MESSAGES,
} from '~/modules/gallery/application/constants/gallery-messages';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { PhotoSetWriterService } from '~/modules/gallery/application/services/photo-set-writer.service';
import { canManagePhotoSet } from '~/modules/gallery/domain/rules/photo-set-access.rule';
import { toPhotoKey } from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type { PhotoRecordType } from '~/modules/gallery/domain/types/photo-set.type';

/**
 * Часть фото другого набора — копиями в этот: так из большого набора собирается компактный.
 * Объекты копирует само хранилище, имена и типы — как в исходном наборе. Набор, куда копируют,
 * меняют его автор и администратор; брать фото можно из любого — смотреть их могут все.
 */
@Injectable()
export class CopyPhotosUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly writer: PhotoSetWriterService,
  ) {}

  async execute(
    setId: string,
    { sourceSetId, photoIds }: CopyPhotosType,
    user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    if (setId === sourceSetId) throw new BadRequestException(GALLERY_MESSAGES.copyToSameSet);

    const [set, source, sourcePhotos] = await Promise.all([
      this.photoSets.findById(setId),
      this.photoSets.findById(sourceSetId),
      this.photoSets.findPhotos(sourceSetId),
    ]);
    if (!set) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManagePhotoSet(user, set)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);
    if (!source) throw new NotFoundException(GALLERY_MESSAGES.copySourceNotFound);

    const byId = new Map(sourcePhotos.map((photo) => [photo.id, photo]));
    const rejected: RejectedPhotoType[] = [];
    const picked: PhotoRecordType[] = [];

    for (const id of new Set(photoIds)) {
      const photo = byId.get(id);

      // фото удалили, пока его отбирали: имени уже не узнать — в отчёте его ID
      if (photo) picked.push(photo);
      else rejected.push({ name: id, reason: PHOTO_REJECT_MESSAGES['source-missing'] });
    }

    const sourceKeyByTarget = new Map(
      picked.map((photo) => [toPhotoKey(set.storagePrefix, photo.name), photo.storageKey]),
    );

    return this.writer.add(
      set,
      picked.map(({ name, mimeType, size }) => ({
        name,
        mimeType,
        size,
        storageKey: toPhotoKey(set.storagePrefix, name),
      })),
      (photo) => this.storage.copy(sourceKeyByTarget.get(photo.storageKey)!, photo.storageKey),
      rejected,
      user,
    );
  }
}
