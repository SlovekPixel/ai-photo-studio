import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

export interface PickedResultRunFilesType {
  run: ResultRunRecordType;
  /** Выбранные результаты, что есть в генерации, — в порядке путей внутри её папки. */
  files: ResultFileRecordType[];
  /** Выбранные, которых в генерации уже нет: их удалили. */
  missingIds: string[];
}

/**
 * Результаты генерации, которые уходят из галереи целиком или выбранными: в архив и на Яндекс Диск.
 * Генерации нет в наборе, в ней нет результатов или хранилище не настроено — ошибка. Удалённые выбранные
 * возвращаются отдельно: архив без них — не то, что выбрали, а идущая выгрузка просто отметит их.
 */
@Injectable()
export class PickResultRunFilesUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /** fileIds — только эти результаты, повторы не в счёт; null — все. */
  async execute(
    setId: string,
    runId: string,
    fileIds: readonly string[] | null,
  ): Promise<PickedResultRunFilesType> {
    const run = await this.resultRuns.findById(runId);
    if (!run || run.setId !== setId) throw new NotFoundException(GALLERY_MESSAGES.runNotFound);
    if (run.filesCount === 0) throw new NotFoundException(GALLERY_MESSAGES.runEmpty);
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

    const files = await this.resultRuns.findFiles(runId);
    if (!fileIds) return { run, files, missingIds: [] };

    const picked = new Set(fileIds);
    const known = new Set(files.map(({ id }) => id));

    return {
      run,
      files: files.filter(({ id }) => picked.has(id)),
      missingIds: [...picked].filter((id) => !known.has(id)),
    };
  }
}
