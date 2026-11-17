import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import {
  DeleteResultFileUseCase,
  type DeletedResultFileType,
} from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findManageableJob } from '~/modules/generations/application/services/find-job';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';

export interface DeletedGenerationResultType extends DeletedResultFileType {
  /** Для журнала: из какой генерации. */
  job: GenerationJobRecordType;
}

/**
 * Один результат генерации: файл — из её папки в наборе, а в истории задача остаётся с пометкой «удалён».
 * Так удаляют и из галереи, и из истории — история всегда знает, каких файлов уже нет.
 * Удаляют автор и администратор, как и генерацию целиком.
 */
@Injectable()
export class DeleteGenerationResultUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly deleteResultFile: DeleteResultFileUseCase,
  ) {}

  async execute(
    id: string,
    fileId: string,
    user: AuthUserType,
  ): Promise<DeletedGenerationResultType> {
    const job = await findManageableJob(this.jobs, id, user);

    // Сначала файл: если хранилище подведёт, результат останется и в галерее, и в истории.
    // Папка — своя у генерации, у перезапуска задачи — исходной генерации
    const deleted = await this.deleteResultFile.execute(
      job.resultsSet.id,
      job.resultsRunId,
      fileId,
      user,
    );
    // Отмечается задача, которая файл сохранила: в папке генерации это может быть и перезапуск.
    // У генераций, записанных до появления истории, задачи о файлах не знают — отмечать нечего
    await this.jobs.markResultDeleted(fileId);

    return { ...deleted, job };
  }
}
