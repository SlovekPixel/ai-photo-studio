import { BadRequestException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { ImageMimeType } from 'constants/images';
import { LOGO_RUN_MAX_PHOTOS } from 'constants/logo-overlay';
import type { AuthUserType } from 'types/auth';
import type { PhotoType, RejectedPhotoType } from 'types/gallery';
import type { LogoPhotosResultType } from 'types/logo-overlay';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { PHOTO_REJECT_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { createStorageFullError } from '~/modules/gallery/application/errors/gallery-errors';
import { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import { checkPhotoFile } from '~/modules/gallery/domain/rules/photo-file.rule';
import type { IncomingPhotoType } from '~/modules/gallery/domain/types/photo-set.type';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import { createOwnerBusyError } from '~/modules/logo-overlay/application/errors/logo-overlay-errors';
import { toLogoPhoto, toLogoRun } from '~/modules/logo-overlay/application/mappers/logo-run.mapper';
import {
  type ILogoOverlayPort,
  LOGO_OVERLAY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-overlay.port';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import { LogoPhotoResolutionError } from '~/modules/logo-overlay/domain/errors/logo-photo-resolution.error';
import {
  toLogoFileKey,
  toLogoOutputMimeType,
  toNumberedFileName,
} from '~/modules/logo-overlay/domain/rules/logo-run.rule';
import type {
  LogoFileRecordType,
  LogoRunRecordType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { describeError } from '~/shared/utils/network-error';

/** Сколько номеров перебрать под повтор имени: в папке столько одинаковых имён не бывает. */
const MAX_NAME_ATTEMPTS = 1000;

/**
 * Часть фото — сразу под логотип: каждое проверяется, получает логотип и ложится в бакет уже с ним.
 * Исходник живёт только в памяти этого запроса — ни на диск, ни в S3 он не попадает. Не-фото и не
 * обработавшиеся — в списке непринятых, остальные сохраняются.
 */
@Injectable()
export class AddLogoPhotosUseCase {
  private readonly logger = new Logger('LogoOverlay');

  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(LOGO_OVERLAY_PORT)
    private readonly overlay: ILogoOverlayPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly visibleRun: VisibleLogoRunService,
    private readonly getStorageUsage: GetStorageUsageUseCase,
    private readonly locks: LogoRunLocksService,
  ) {}

  async execute(
    runId: string,
    files: IncomingPhotoType[],
    user: AuthUserType,
  ): Promise<LogoPhotosResultType> {
    const run = await this.visibleRun.find(runId, user);
    if (run.kind === 'svg' && !this.locks.hasSvg(run.ownerId, run.id)) {
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: 'Запуск SVG завершён. Начните новый запуск с вашим SVG.',
      });
    }
    const batch = this.locks.beginBatch(run.ownerId, run.id);
    if (!batch) throw createOwnerBusyError();

    try {
      return await this.processBatch(run, files, batch);
    } finally {
      batch.end();
    }
  }

  private async processBatch(
    run: LogoRunRecordType,
    files: IncomingPhotoType[],
    { svg, isClosing }: NonNullable<ReturnType<LogoRunLocksService['beginBatch']>>,
  ): Promise<LogoPhotosResultType> {
    if (files.length === 0) throw new BadRequestException(LOGO_MESSAGES.noFiles);
    if (run.filesCount + files.length > LOGO_RUN_MAX_PHOTOS) throw this.runFull(run, files.length);
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

    const processed: PhotoType[] = [];
    const rejected: RejectedPhotoType[] = [];

    for (const { originalName, data } of files) {
      if (isClosing()) break;
      const check = checkPhotoFile(originalName, data);
      if (check.status === 'rejected') {
        rejected.push({ name: originalName, reason: PHOTO_REJECT_MESSAGES[check.reason] });
        continue;
      }

      const mimeType = toLogoOutputMimeType(check.name);
      let output: Buffer;
      try {
        output = svg
          ? await this.overlay.apply(data, mimeType, svg)
          : await this.overlay.apply(data, mimeType);
      } catch (error) {
        if (error instanceof LogoPhotoResolutionError) {
          rejected.push({ name: originalName, reason: error.message });
          continue;
        }
        this.logger.warn(`Логотип не наложился на «${originalName}»: ${describeError(error)}`);
        rejected.push({ name: originalName, reason: LOGO_MESSAGES.overlayFailed });
        continue;
      }

      const saved = await this.save(run, check.name, mimeType, output);
      if (saved) processed.push(toLogoPhoto(saved));
      else rejected.push({ name: originalName, reason: LOGO_MESSAGES.saveFailed });
    }

    const updated = (await this.runs.findById(run.id)) ?? run;

    return {
      run: toLogoRun(updated),
      processed,
      rejected,
      usage: await this.getStorageUsage.execute(),
    };
  }

  /**
   * Сначала — запись в опись (имя, место в запуске и в хранилище проверяются одной операцией), потом файл:
   * так в бакете не остаётся файлов без записи. Занятое имя — с номером, как в приложении.
   */
  private async save(
    run: LogoRunRecordType,
    name: string,
    mimeType: ImageMimeType,
    data: Buffer,
  ): Promise<LogoFileRecordType | null> {
    for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt++) {
      const fileName = attempt === 1 ? name : toNumberedFileName(name, attempt);
      const storageKey = toLogoFileKey(run.storagePrefix, fileName);
      const added = await this.runs.addFile(
        run.id,
        { name: fileName, storageKey, mimeType, size: data.length },
        { maxFiles: LOGO_RUN_MAX_PHOTOS, maxTotalBytes: PHOTO_STORAGE_LIMIT_BYTES },
      );

      if (added === 'name-taken') continue;
      if (added === 'run-not-found')
        throw new ErrorWithDetails({
          status: HttpStatus.NOT_FOUND,
          message: LOGO_MESSAGES.runNotFound,
        });
      if (added === 'run-full') throw this.runFull(run, 1);
      if (added === 'storage-full') {
        const { usedBytes } = await this.getStorageUsage.execute();
        throw createStorageFullError(usedBytes, data.length);
      }

      try {
        await this.storage.put(storageKey, data, mimeType);

        return added;
      } catch (error) {
        await this.runs.deleteFiles([added.id]);
        this.logger.warn(`Фото с логотипом не сохранилось: ${storageKey}: ${describeError(error)}`);

        return null;
      }
    }

    return null;
  }

  private runFull(run: LogoRunRecordType, adding: number): ErrorWithDetails {
    return new ErrorWithDetails({
      status: HttpStatus.CONFLICT,
      message: LOGO_MESSAGES.runFull,
      details: LOGO_MESSAGES.runFullDetails(run.filesCount, adding),
    });
  }
}
