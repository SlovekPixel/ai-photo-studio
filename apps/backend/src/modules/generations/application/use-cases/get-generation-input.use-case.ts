import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { GenerationInputFieldName } from 'constants/generations';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findJob } from '~/modules/generations/application/services/find-job';
import { storedImagesOf } from '~/modules/generations/domain/rules/stored-input.rule';
import type { StoredFileType } from '~/shared/http/file-response';

/** Изображение из формы запуска потоком — для истории: что было на входе. Видят все вошедшие. */
@Injectable()
export class GetGenerationInputUseCase {
  private readonly logger = new Logger('Generations');

  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(id: string, field: GenerationInputFieldName): Promise<StoredFileType> {
    const job = await findJob(this.jobs, id);
    const input = storedImagesOf(job.input).find((stored) => stored.field === field);
    if (!input) throw new NotFoundException(GENERATIONS_MESSAGES.inputNotFound);

    const { image } = input;
    // генерация, снятая с очереди, или набор её результатов удалили — изображения уже нет
    const content = await this.storage.read(image.key);
    if (!content) {
      this.logger.debug(`Изображения формы генерации ${id} нет в хранилище: ${image.key}`);
      throw new NotFoundException(GENERATIONS_MESSAGES.inputFileMissing);
    }

    return {
      file: { name: image.originalName, mimeType: image.mimeType, size: image.size },
      content,
    };
  }
}
