import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { PhotoSetDetailsType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  toPhoto,
  toPhotoSet,
  toResultRun,
} from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

import { isLibraryPhotoSet } from '~/modules/gallery/domain/rules/photo-set-access.rule';

/** Набор со списком фото и генераций с результатами — для просмотра. Файлы отдаются отдельно. */
@Injectable()
export class GetPhotoSetUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(id: string, user: AuthUserType): Promise<PhotoSetDetailsType> {
    const [set, photos, runs] = await Promise.all([
      this.photoSets.findById(id),
      this.photoSets.findPhotos(id),
      this.resultRuns.findBySet(id),
    ]);

    if (!set || !isLibraryPhotoSet(set)) throw new NotFoundException(GALLERY_MESSAGES.setNotFound);

    return {
      ...toPhotoSet(set, user),
      photos: photos.map(toPhoto),
      runs: runs
        .filter(({ workflow }) => workflow !== 'seedvr2-upscale')
        .map((run) => toResultRun(run, user)),
    };
  }
}
