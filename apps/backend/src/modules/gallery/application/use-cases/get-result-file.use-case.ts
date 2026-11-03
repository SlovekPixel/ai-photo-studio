import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import type { StoredFileType } from '~/shared/http/file-response';

/** Файл результата потоком — так же, как фото набора. */
@Injectable()
export class GetResultFileUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(setId: string, runId: string, fileId: string): Promise<StoredFileType> {
    const [run, file] = await Promise.all([
      this.resultRuns.findById(runId),
      this.resultRuns.findFile(runId, fileId),
    ]);
    if (!run || run.setId !== setId || !file)
      throw new NotFoundException(GALLERY_MESSAGES.resultFileNotFound);

    const content = await this.storage.read(file.storageKey);
    if (!content) {
      this.logger.warn(`Результат есть в описи, но не в хранилище: ${file.storageKey}`);
      throw new NotFoundException(GALLERY_MESSAGES.photoFileMissing);
    }

    return { file, content };
  }
}
