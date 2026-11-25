import { Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import type { LogoRunRecordType } from '~/modules/logo-overlay/domain/types/logo-run.type';

/** Запуск закончился или отменён: пользователь может начать следующий. Фото в нём остаются. */
@Injectable()
export class FinishLogoRunUseCase {
  constructor(
    private readonly visibleRun: VisibleLogoRunService,
    private readonly locks: LogoRunLocksService,
  ) {}

  async execute(runId: string, user: AuthUserType): Promise<LogoRunRecordType> {
    const run = await this.visibleRun.find(runId, user);
    await this.locks.release(run.id);

    return run;
  }
}
