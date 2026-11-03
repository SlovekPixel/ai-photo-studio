import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PHOTO_SET_MAX_PHOTOS, PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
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
  createSetFullError,
  createStorageFullError,
} from '~/modules/gallery/application/errors/gallery-errors';
import {
  toPhoto,
  toPhotoSet,
  toStorageUsage,
} from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
  type PhotoSetsLimitsType,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type {
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';

const LIMITS: PhotoSetsLimitsType = {
  maxTotalBytes: PHOTO_STORAGE_LIMIT_BYTES,
  maxPhotosPerSet: PHOTO_SET_MAX_PHOTOS,
};

/** Как появляется файл нового фото: загрузка пишет содержимое, копирование копирует объект хранилища. */
export type WritePhotoFileType = (photo: PhotoRecordType) => Promise<void>;

/**
 * Фото в набор — общее для загрузки и копирования. Сначала опись: лимиты (фото в наборе, общий объём)
 * проверяются одной операцией с записью. Потом файлы; незаписанные убираются из описи.
 * Если набор удалили, пока писались файлы, записанное стирается: его объекты никому не принадлежат.
 */
@Injectable()
export class PhotoSetWriterService {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /** rejected — что вызывающий уже отклонил сам; сюда добавятся занятые имена и незаписанные файлы. */
  async add(
    set: PhotoSetRecordType,
    photos: NewPhotoType[],
    writeFile: WritePhotoFileType,
    rejected: RejectedPhotoType[],
    user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    const saved = photos.length > 0 ? await this.save(set, photos, writeFile, rejected) : [];

    const current = await this.photoSets.findById(set.id);
    if (!current) {
      await this.storage.delete(saved.map(({ storageKey }) => storageKey));
      throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    }

    return {
      set: toPhotoSet(current, user),
      uploaded: saved.map(toPhoto),
      rejected,
      usage: toStorageUsage(await this.photoSets.getUsedBytes()),
    };
  }

  private async save(
    set: PhotoSetRecordType,
    photos: NewPhotoType[],
    writeFile: WritePhotoFileType,
    rejected: RejectedPhotoType[],
  ): Promise<PhotoRecordType[]> {
    const result = await this.photoSets.addPhotos(set.id, photos, LIMITS);

    if (result.status === 'set-not-found')
      throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (result.status === 'set-full') throw createSetFullError(set.photosCount, photos.length);
    if (result.status === 'storage-full')
      throw createStorageFullError(
        await this.photoSets.getUsedBytes(),
        photos.reduce((sum, photo) => sum + photo.size, 0),
      );

    for (const { name } of result.duplicates)
      rejected.push({ name, reason: PHOTO_REJECT_MESSAGES.duplicate });

    const writes = await Promise.allSettled(result.photos.map(writeFile));
    const failed = result.photos.filter((_, index) => writes[index]!.status === 'rejected');

    if (failed.length === 0) return result.photos;

    await this.photoSets.deletePhotos(failed.map(({ id }) => id));
    const reason: unknown = writes.find((write) => write.status === 'rejected')?.reason;
    this.logger.error(`Набор «${set.name}»: не сохранено файлов — ${failed.length}`, reason);

    // Не записалось ничего — хранилище недоступно целиком (нет ключей, S3 лежит):
    // это ошибка запроса с причиной, а не список «непринятых» файлов
    if (failed.length === result.photos.length) throw reason;

    for (const { name } of failed)
      rejected.push({ name, reason: PHOTO_REJECT_MESSAGES['save-failed'] });

    return result.photos.filter((photo) => !failed.includes(photo));
  }
}
