import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { LogoRunType } from 'types/logo-overlay';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { toLogoRun } from '~/modules/logo-overlay/application/mappers/logo-run.mapper';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { toLogoRunPrefix } from '~/modules/logo-overlay/domain/rules/logo-run.rule';
import { toRunName } from '~/shared/utils/run-name';

/** Новый запуск — пустой «архив»: фото в него уходят частями (AddLogoPhotosUseCase). */
@Injectable()
export class CreateLogoRunUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(owner: AuthUserType): Promise<LogoRunType> {
    // без хранилища результат некуда положить — сразу, а не после загрузки первой части
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

    const id = randomUUID();
    const createdAt = new Date();

    return toLogoRun(
      await this.runs.create({
        id,
        name: toRunName(owner.login, createdAt),
        ownerId: owner.id,
        ownerLogin: owner.login,
        storagePrefix: toLogoRunPrefix(id),
        createdAt,
      }),
    );
  }
}
