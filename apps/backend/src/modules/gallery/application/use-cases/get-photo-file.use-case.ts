import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { StoredFileType } from '~/shared/http/file-response';

/** Файл фото потоком: целиком в память он не читается. */
@Injectable()
export class GetPhotoFileUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(setId: string, photoId: string): Promise<StoredFileType> {
    const photo = await this.photoSets.findPhoto(setId, photoId);
    if (!photo) throw new NotFoundException(GALLERY_MESSAGES.photoNotFound);

    const content = await this.storage.read(photo.storageKey);
    if (!content) {
      this.logger.warn(`Фото есть в описи, но не в хранилище: ${photo.storageKey}`);
      throw new NotFoundException(GALLERY_MESSAGES.photoFileMissing);
    }

    return { file: photo, content };
  }
}
