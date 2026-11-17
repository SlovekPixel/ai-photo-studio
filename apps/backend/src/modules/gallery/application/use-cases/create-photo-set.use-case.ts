import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { CreatePhotoSetType, PhotoSetType } from 'types/gallery';
import { createNameTakenError } from '~/modules/gallery/application/errors/gallery-errors';
import { toPhotoSet } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { toPhotoSetPrefix } from '~/modules/gallery/domain/rules/photo-set-storage.rule';

// папку с именем нового набора занимает разве что набор, переименованный из этого названия, — больше попыток не нужно
const MAX_PREFIX_ATTEMPTS = 20;

/** Пустой набор: фото в него догружаются частями (UploadPhotosUseCase). */
@Injectable()
export class CreatePhotoSetUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute({ name }: CreatePhotoSetType, user: AuthUserType): Promise<PhotoSetType> {
    for (let attempt = 1; attempt <= MAX_PREFIX_ATTEMPTS; attempt++) {
      // название проверено схемой: в нём нет точек и слэшей, поэтому оно годится в имя папки
      const set = await this.photoSets.create({
        name,
        ownerId: user.id,
        ownerLogin: user.login,
        storagePrefix: toPhotoSetPrefix(name, attempt),
      });

      if (set === 'name-taken') throw createNameTakenError();
      if (set === 'prefix-taken') continue;

      this.logger.log(`Набор «${name}» создан пользователем ${user.login}`);

      return toPhotoSet(set, user);
    }

    throw new Error(
      `Нет свободной папки для набора «${name}» после ${MAX_PREFIX_ATTEMPTS} попыток`,
    );
  }
}
