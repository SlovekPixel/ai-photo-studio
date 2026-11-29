import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { PhotoSetType, RenamePhotoSetType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { createNameTakenError } from '~/modules/gallery/application/errors/gallery-errors';
import { toPhotoSet } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  canManageGallery,
  isLibraryPhotoSet,
} from '~/modules/gallery/domain/rules/photo-set-access.rule';

export interface RenamedPhotoSetType {
  /** Прежнее название — для журнала. */
  previousName: string;
  set: PhotoSetType;
}

/**
 * Новое название набора — автором или администратором. Меняется только название: файлы остаются
 * в прежней «папке» хранилища, поэтому переименование мгновенное и не мешает идущим генерациям.
 * В истории генераций набор остаётся под названием на момент их запуска.
 */
@Injectable()
export class RenamePhotoSetUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
  ) {}

  async execute(
    id: string,
    { name }: RenamePhotoSetType,
    user: AuthUserType,
  ): Promise<RenamedPhotoSetType> {
    const set = await this.photoSets.findById(id);
    if (!set || !isLibraryPhotoSet(set)) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);

    const renamed = await this.photoSets.rename(id, name);
    if (renamed === 'set-not-found') throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (renamed === 'name-taken') throw createNameTakenError();

    this.logger.log(`Набор «${set.name}» переименован в «${name}» пользователем ${user.login}`);

    return { previousName: set.name, set: toPhotoSet(renamed, user) };
  }
}
