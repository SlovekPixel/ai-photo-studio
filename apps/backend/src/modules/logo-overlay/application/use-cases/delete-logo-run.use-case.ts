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
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import type { LogoRunRecordType } from '~/modules/logo-overlay/domain/types/logo-run.type';

/** «Архив» целиком — по кнопке: его папка в бакете и опись. Сам по времени он не удаляется. */
@Injectable()
export class DeleteLogoRunUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly visibleRun: VisibleLogoRunService,
    private readonly getStorageUsage: GetStorageUsageUseCase,
    private readonly locks: LogoRunLocksService,
  ) {}

  async execute(
    runId: string,
    user: AuthUserType,
  ): Promise<{ run: LogoRunRecordType; result: LogoStorageResultType }> {
    const run = await this.visibleRun.find(runId, user);

    // сначала файлы: сбой хранилища оставит запись — и удаление можно повторить
    await this.storage.deleteByPrefix(run.storagePrefix);
    await this.runs.delete(run.id);
    // удалили идущий запуск — его автор может начать новый
    this.locks.release(run.id);

    return { run, result: { usage: await this.getStorageUsage.execute() } };
  }
}
