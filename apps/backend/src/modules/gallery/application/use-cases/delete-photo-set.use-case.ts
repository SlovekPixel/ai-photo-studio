import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import {
  canManageGallery,
  isLibraryPhotoSet,
} from '~/modules/gallery/domain/rules/photo-set-access.rule';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';

/** Удаляет набор целиком — файлы и опись. Место в хранилище освобождается. */
@Injectable()
export class DeletePhotoSetUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /** Удалённый набор — для журнала. */
  async execute(id: string, user: AuthUserType): Promise<PhotoSetRecordType> {
    const set = await this.photoSets.findById(id);
    if (!set || !isLibraryPhotoSet(set)) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);

    // Сначала файлы: если хранилище подведёт, набор останется и удаление можно повторить.
    // Пока набор в описи, его название занято — новый набор в эту же папку не попадёт.
    // изображения форм генераций этого набора лежат не в его папке — их ключи берутся из описи
    await this.storage.delete(await this.resultRuns.findInputKeysBySet(id));
    await this.storage.deleteByPrefix(set.storagePrefix);
    await this.photoSets.delete(id);

    this.logger.log(
      `Набор «${set.name}» удалён пользователем ${user.login}: фото ${set.photosCount}`,
    );

    return set;
  }
}
