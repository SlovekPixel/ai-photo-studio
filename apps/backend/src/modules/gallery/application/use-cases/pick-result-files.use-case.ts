import { Inject, Injectable } from '@nestjs/common';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import {
  type IPhotoSetsRepositoryPort,
  PHOTO_SETS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

export interface PickedResultRunType {
  run: ResultRunRecordType;
  setName: string;
  /** Выбранные результаты этой генерации — в порядке путей внутри её папки. */
  files: ResultFileRecordType[];
}

export interface PickedResultFilesType {
  /** Генерации выбранных результатов — новые первыми, как в ленте. */
  runs: PickedResultRunType[];
  /** Выбранные, которых уже нет: результат или вся генерация удалены. */
  missingIds: string[];
}

/**
 * Выбранные результаты любых генераций — для общего архива и выгрузки на Яндекс Диск: каждый со своей
 * генерацией и набором. Хранилище не настроено — ошибка; удалённые выбранные возвращаются отдельно.
 */
@Injectable()
export class PickResultFilesUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /** Повторы ID не в счёт. */
  async execute(fileIds: readonly string[]): Promise<PickedResultFilesType> {
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

    const picked = [...new Set(fileIds)];
    const files = await this.resultRuns.findFilesByIds(picked);
    const found = new Set(files.map(({ id }) => id));
    const byRun = new Map<string, ResultFileRecordType[]>();
    for (const file of files) {
      const group = byRun.get(file.runId);
      if (group) group.push(file);
      else byRun.set(file.runId, [file]);
    }

    const runs: PickedResultRunType[] = [];
    for (const [runId, runFiles] of byRun) {
      const run = await this.resultRuns.findById(runId);
      const set = run && (await this.photoSets.findById(run.setId));
      // генерацию или набор удалили между запросами — их результатов уже нет
      if (!run || !set) {
        for (const { id } of runFiles) found.delete(id);
        continue;
      }

      runs.push({ run, setName: set.name, files: runFiles });
    }
    runs.sort((a, b) => b.run.createdAt.getTime() - a.run.createdAt.getTime());

    return { runs, missingIds: picked.filter((id) => !found.has(id)) };
  }
}
