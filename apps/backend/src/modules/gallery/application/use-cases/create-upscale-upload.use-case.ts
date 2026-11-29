import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { UPSCALE_UPLOAD_CATEGORY_ID } from 'constants/gallery';
import type { AuthUserType } from 'types/auth';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';

/** Внутреннее хранилище исходников и результатов одного апскейла. */
@Injectable()
export class CreateUpscaleUploadUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly sets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(user: AuthUserType): Promise<PhotoSetRecordType> {
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();
    const key = randomUUID();
    const date = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const name = `Фото ${date} ${key.slice(0, 8)}`;
    const set = await this.sets.create({
      section: 'product',
      categoryId: UPSCALE_UPLOAD_CATEGORY_ID,
      wbFolder: null,
      name,
      ownerId: user.id,
      ownerLogin: user.login,
      storagePrefix: `upscale-uploads/${key}`,
      isUpscaleUpload: true,
    });

    if (set === 'category-not-found')
      throw new ConflictException(GALLERY_MESSAGES.categoryNotFound);
    if (typeof set === 'string') throw new ConflictException(GALLERY_MESSAGES.nameTaken);
    return set;
  }
}
