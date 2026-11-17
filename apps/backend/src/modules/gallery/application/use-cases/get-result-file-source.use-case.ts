import { Inject, Injectable } from '@nestjs/common';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import type { ResultFileSourceType } from '~/modules/gallery/domain/types/result-run.type';

export type GetResultFileSourceResultType =
  ResultFileSourceType | 'run-not-found' | 'file-not-found';

/**
 * Результат генерации как исходник точечной правки (нужен modules/generations):
 * ключ файла, его папка и занятые в ней имена — правка ляжет рядом с исходным.
 */
@Injectable()
export class GetResultFileSourceUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(runId: string, fileId: string): Promise<GetResultFileSourceResultType> {
    const run = await this.resultRuns.findById(runId);
    if (!run) return 'run-not-found';

    const [set, files] = await Promise.all([
      this.photoSets.findById(run.setId),
      this.resultRuns.findFiles(runId),
    ]);
    // набор удалили вместе с папкой между двумя запросами
    if (!set) return 'run-not-found';

    const file = files.find(({ id }) => id === fileId);
    if (!file) return 'file-not-found';

    return {
      set: { id: set.id, name: set.name },
      run: { id: run.id, folder: run.folder },
      file: {
        id: file.id,
        name: file.name,
        storageKey: file.storageKey,
        mimeType: file.mimeType,
      },
      takenNames: files.map(({ name }) => name),
    };
  }
}
