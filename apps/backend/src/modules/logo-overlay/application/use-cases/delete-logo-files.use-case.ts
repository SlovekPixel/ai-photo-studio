import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { LogoStorageResultType } from 'types/logo-overlay';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';

/** Выбранные фото запуска — из бакета и описи; запуск остаётся. Уже удалённые пропускаются. */
@Injectable()
export class DeleteLogoFilesUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly visibleRun: VisibleLogoRunService,
    private readonly getStorageUsage: GetStorageUsageUseCase,
  ) {}

  async execute(
    runId: string,
    fileIds: readonly string[],
    user: AuthUserType,
  ): Promise<{ deleted: number; result: LogoStorageResultType }> {
    const run = await this.visibleRun.find(runId, user);
    const picked = new Set(fileIds);
    const files = (await this.runs.findFiles(run.id)).filter(({ id }) => picked.has(id));

    if (files.length > 0) {
      await this.storage.delete(files.map(({ storageKey }) => storageKey));
      await this.runs.deleteFiles(files.map(({ id }) => id));
    }

    return { deleted: files.length, result: { usage: await this.getStorageUsage.execute() } };
  }
}
