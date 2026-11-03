import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { ResultRunDetailsType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { toResultFile, toResultRun } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

/** Результаты одной генерации набора — для просмотра. Файлы отдаёт GetResultFileUseCase. */
@Injectable()
export class GetResultRunUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(setId: string, runId: string, user: AuthUserType): Promise<ResultRunDetailsType> {
    const [run, files] = await Promise.all([
      this.resultRuns.findById(runId),
      this.resultRuns.findFiles(runId),
    ]);
    if (!run || run.setId !== setId) throw new NotFoundException(GALLERY_MESSAGES.runNotFound);

    return { ...toResultRun(run, user), files: files.map(toResultFile) };
  }
}
