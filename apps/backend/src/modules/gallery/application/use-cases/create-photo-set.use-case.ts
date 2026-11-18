import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { CreatePhotoSetType, PhotoSetType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { createNameTakenError } from '~/modules/gallery/application/errors/gallery-errors';
import { toPhotoSet } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  CATEGORIES_REPOSITORY_PORT,
  type ICategoriesRepositoryPort,
} from '~/modules/gallery/application/ports/categories-repository.port';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { canManageGallery } from '~/modules/gallery/domain/rules/photo-set-access.rule';
import {
  toLocationFolders,
  toPhotoSetPrefix,
} from '~/modules/gallery/domain/rules/photo-set-storage.rule';

// папку с путём нового набора занимает разве что набор, переименованный из этого названия, — больше попыток не нужно
const MAX_PREFIX_ATTEMPTS = 20;

const categoryNotFound = () => new NotFoundException(GALLERY_MESSAGES.categoryNotFound);

/**
 * Пустой набор в папке галереи — артикул в подкатегории фото товара или папка в «Воронках»
 * или «Обложках» контента WB. Фото в него догружаются частями (UploadPhotosUseCase). Только администратор.
 */
@Injectable()
export class CreatePhotoSetUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(CATEGORIES_REPOSITORY_PORT)
    private readonly categories: ICategoriesRepositoryPort,
  ) {}

  async execute(
    { name, ...location }: CreatePhotoSetType,
    user: AuthUserType,
  ): Promise<PhotoSetType> {
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);

    const category = await this.categories.findById(location.categoryId);
    if (!category) throw categoryNotFound();

    // путь в бакете — путь в галерее: названия проверены схемой, в них нет точек и слэшей
    const folders = toLocationFolders(location, category.name);

    for (let attempt = 1; attempt <= MAX_PREFIX_ATTEMPTS; attempt++) {
      const set = await this.photoSets.create({
        ...location,
        name,
        ownerId: user.id,
        ownerLogin: user.login,
        storagePrefix: toPhotoSetPrefix(folders, name, attempt),
      });

      if (set === 'category-not-found') throw categoryNotFound();
      if (set === 'name-taken') throw createNameTakenError();
      if (set === 'prefix-taken') continue;

      this.logger.log(
        `Набор «${[...folders, name].join(' / ')}» создан пользователем ${user.login}`,
      );

      return toPhotoSet(set, user);
    }

    throw new Error(
      `Нет свободной папки для набора «${name}» после ${MAX_PREFIX_ATTEMPTS} попыток`,
    );
  }
}
