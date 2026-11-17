import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import { DeleteRunFilesUseCase } from '~/modules/gallery/application/use-cases/delete-run-files.use-case';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findManageableJob } from '~/modules/generations/application/services/find-job';
import { isJobActive } from '~/modules/generations/domain/rules/generation-job.rule';
import { toStoredInputsPrefix } from '~/modules/generations/domain/rules/stored-input.rule';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Удаляет закончившуюся генерацию из истории вместе с тем, что она сохранила:
 * её папкой в results/ набора и изображениями формы. Место в хранилище освобождается.
 * У перезапуска задачи своей папки нет — из папки исходной генерации уходит только его результат.
 * Удаляют автор и администратор.
 */
@Injectable()
export class DeleteGenerationUseCase {
  private readonly logger = new Logger('Generations');

  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly deleteResultRun: DeleteResultRunUseCase,
    private readonly deleteRunFiles: DeleteRunFilesUseCase,
  ) {}

  /** Удалённая генерация — для журнала. */
  async execute(id: string, user: AuthUserType): Promise<GenerationJobRecordType> {
    const job = await findManageableJob(this.jobs, id, user);
    if (isJobActive(job.status))
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GENERATIONS_MESSAGES.jobStillActive,
        details: GENERATIONS_MESSAGES.jobStillActiveDetails,
      });

    // Сначала файлы: если хранилище подведёт, генерация останется и удаление можно повторить
    if (job.resultsRunId === job.id) await this.deleteResultRun.execute(job.id);
    else
      await this.deleteRunFiles.execute(
        job.resultsRunId,
        job.items.flatMap(({ resultFileId }) => (resultFileId ? [resultFileId] : [])),
      );
    // изображения формы генерации, которая так и не началась, в описи галереи не числятся
    await this.storage.deleteByPrefix(toStoredInputsPrefix(job.id));
    await this.jobs.delete(job.id);

    this.logger.log(`Генерация ${job.id} (${job.ownerLogin}) удалена пользователем ${user.login}`);

    return job;
  }
}
