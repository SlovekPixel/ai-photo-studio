import { Inject, Injectable } from '@nestjs/common';
import type { StorageUsageType } from 'types/gallery';
import { toStorageUsage } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';

/**
 * Сколько места заняли фото наборов и файлы генераций вместе — то же число, что ограничивает
 * загрузку, копирование и сохранение результатов. Для шкалы в шапке: без списка наборов.
 */
@Injectable()
export class GetStorageUsageUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute(): Promise<StorageUsageType> {
    return toStorageUsage(await this.photoSets.getUsedBytes());
  }
}
