import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { LogoRunsListType } from 'types/logo-overlay';
import { toLogoRun } from '~/modules/logo-overlay/application/mappers/logo-run.mapper';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';

/** «Архивы»: пользователю — свои запуски, администратору — всех; новые первыми. */
@Injectable()
export class GetLogoRunsUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
  ) {}

  async execute(user: AuthUserType): Promise<LogoRunsListType> {
    const runs = await this.runs.findAll(user.isAdmin ? null : user.id);

    return { items: runs.map(toLogoRun) };
  }
}
