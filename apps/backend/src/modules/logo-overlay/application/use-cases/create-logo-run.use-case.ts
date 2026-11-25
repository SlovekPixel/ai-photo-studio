import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { SvgPlacementType } from 'constants/logo-overlay';
import type { AuthUserType } from 'types/auth';
import type { LogoRunType } from 'types/logo-overlay';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { createOwnerBusyError } from '~/modules/logo-overlay/application/errors/logo-overlay-errors';
import { toLogoRun } from '~/modules/logo-overlay/application/mappers/logo-run.mapper';
import {
  type ILogoOverlayPort,
  LOGO_OVERLAY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-overlay.port';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { toLogoRunPrefix } from '~/modules/logo-overlay/domain/rules/logo-run.rule';
import { toRunName } from '~/shared/utils/run-name';

/**
 * Новый запуск — пустой «архив»: фото в него уходят частями (AddLogoPhotosUseCase). У пользователя один
 * запуск за раз: пока идёт прежний, новый не начнётся (LogoRunLocksService).
 */
@Injectable()
export class CreateLogoRunUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly locks: LogoRunLocksService,
    @Inject(LOGO_OVERLAY_PORT)
    private readonly overlay: ILogoOverlayPort,
  ) {}

  async execute(
    owner: AuthUserType,
    svg?: { raster: Buffer; placement: SvgPlacementType },
  ): Promise<LogoRunType> {
    const id = randomUUID();
    // до первого await: два запуска из двух вкладок сразу оба не пройдут
    if (!this.locks.acquire(owner.id, id)) throw createOwnerBusyError();

    try {
      // без хранилища результат некуда положить — сразу, а не после загрузки первой части
      if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

      if (svg) {
        const prepared = await this.overlay.prepareSvg(svg.raster, svg.placement);
        if (!this.locks.setSvg(owner.id, id, prepared)) throw createOwnerBusyError();
      }
      const createdAt = new Date();

      return toLogoRun(
        await this.runs.create({
          id,
          name: toRunName(owner.login, createdAt),
          ownerId: owner.id,
          ownerLogin: owner.login,
          kind: svg ? 'svg' : 'logo',
          storagePrefix: toLogoRunPrefix(id),
          createdAt,
        }),
      );
    } catch (error) {
      await this.locks.release(id);
      throw error;
    }
  }
}
