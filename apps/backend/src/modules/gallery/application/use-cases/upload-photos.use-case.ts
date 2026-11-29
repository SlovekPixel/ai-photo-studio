import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { PhotosUploadResultType, RejectedPhotoType } from 'types/gallery';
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
import { checkPhotoFile } from '~/modules/gallery/domain/rules/photo-file.rule';
import {
  canManageGallery,
  isLibraryPhotoSet,
} from '~/modules/gallery/domain/rules/photo-set-access.rule';
import { toNameKey, toPhotoKey } from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type {
  IncomingPhotoType,
  NewPhotoType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';

interface AcceptedPhotoType {
  photo: NewPhotoType;
  data: Buffer;
}

/**
 * Часть папки в набор. Каждый файл проверяется отдельно: не-фото попадают в список непринятых,
 * а остальные сохраняются. Лимиты (фото в наборе, общий объём) — на всю часть сразу.
 */
@Injectable()
export class UploadPhotosUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly writer: PhotoSetWriterService,
  ) {}

  async execute(
    setId: string,
    files: IncomingPhotoType[],
    user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    const set = await this.photoSets.findById(setId);
    if (!set || !isLibraryPhotoSet(set)) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);
    return this.upload(set, files, user);
  }

  async uploadForUpscale(
    setId: string,
    files: IncomingPhotoType[],
    user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    const set = await this.photoSets.findById(setId);
    if (!set?.isUpscaleUpload || set.ownerId !== user.id)
      throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    return this.upload(set, files, user);
  }

  private async upload(
    set: PhotoSetRecordType,
    files: IncomingPhotoType[],
    user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    if (files.length === 0) throw new BadRequestException(GALLERY_MESSAGES.noFiles);

    const rejected: RejectedPhotoType[] = [];
    const accepted = this.checkFiles(set, files, rejected);
    const dataByKey = new Map(accepted.map(({ photo, data }) => [photo.storageKey, data]));

    return this.writer.add(
      set,
      accepted.map(({ photo }) => photo),
      (photo) =>
        this.storage.put(photo.storageKey, dataByKey.get(photo.storageKey)!, photo.mimeType),
      rejected,
      user,
    );
  }

  private checkFiles(
    set: PhotoSetRecordType,
    files: IncomingPhotoType[],
    rejected: RejectedPhotoType[],
  ): AcceptedPhotoType[] {
    // по имени без учёта регистра — как и в описи набора (toNameKey)
    const accepted = new Map<string, AcceptedPhotoType>();

    for (const { originalName, data } of files) {
      const check = checkPhotoFile(originalName, data);

      if (check.status === 'rejected') {
        rejected.push({ name: originalName, reason: PHOTO_REJECT_MESSAGES[check.reason] });
        continue;
      }

      const nameKey = toNameKey(check.name);
      if (accepted.has(nameKey)) {
        rejected.push({ name: originalName, reason: PHOTO_REJECT_MESSAGES.duplicate });
        continue;
      }

      accepted.set(nameKey, {
        photo: {
          name: check.name,
          mimeType: check.mimeType,
          size: data.length,
          storageKey: toPhotoKey(set.storagePrefix, check.name),
        },
        data,
      });
    }

    return [...accepted.values()];
  }
}
