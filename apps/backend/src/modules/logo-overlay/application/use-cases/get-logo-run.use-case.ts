import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { LogoRunDetailsType } from 'types/logo-overlay';
import { toLogoPhoto, toLogoRun } from '~/modules/logo-overlay/application/mappers/logo-run.mapper';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';

/** Запуск с его фото — для галереи результатов. */
@Injectable()
export class GetLogoRunUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    private readonly visibleRun: VisibleLogoRunService,
  ) {}

  async execute(runId: string, user: AuthUserType): Promise<LogoRunDetailsType> {
    const run = await this.visibleRun.find(runId, user);
    const files = await this.runs.findFiles(run.id);

    return { ...toLogoRun(run), files: files.map(toLogoPhoto) };
  }
}
