import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { canSeeLogoRun } from '~/modules/logo-overlay/domain/rules/logo-run.rule';
import type { LogoRunRecordType } from '~/modules/logo-overlay/domain/types/logo-run.type';

/** Запуск, который пользователь видит: свой или любой — администратору. Чужой — 404, как несуществующий. */
@Injectable()
export class VisibleLogoRunService {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
  ) {}

  async find(runId: string, user: AuthUserType): Promise<LogoRunRecordType> {
    const run = await this.runs.findById(runId);
    if (!run || !canSeeLogoRun(user, run)) throw new NotFoundException(LOGO_MESSAGES.runNotFound);

    return run;
  }
}
