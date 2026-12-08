import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { PhotoFileService } from '~/core/storage/application/services/photo-file.service';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import type { StoredFileType } from '~/shared/http/file-response';

/** Фото с логотипом потоком — для галереи результатов. */
@Injectable()
export class GetLogoFileUseCase {
  private readonly logger = new Logger('LogoOverlay');

  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    private readonly files: PhotoFileService,
    private readonly visibleRun: VisibleLogoRunService,
  ) {}

  async execute(
    runId: string,
    fileId: string,
    user: AuthUserType,
    preview = false,
  ): Promise<StoredFileType> {
    const run = await this.visibleRun.find(runId, user);
    const file = (await this.runs.findFiles(run.id)).find(({ id }) => id === fileId);
    if (!file) throw new NotFoundException(LOGO_MESSAGES.fileNotFound);

    const stored = await this.files.read(file, preview);
    if (!stored) {
      this.logger.warn(`Фото есть в описи, но не в хранилище: ${file.storageKey}`);
      throw new NotFoundException(LOGO_MESSAGES.fileMissing);
    }

    return stored;
  }
}
