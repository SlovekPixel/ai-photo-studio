import { Inject, Injectable } from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

/**
 * Отдельные результаты из папки чужой генерации — то, что сохранил перезапуск задачи
 * (нужен modules/generations): его удаляют из истории вместе с его результатом,
 * а остальные результаты папки остаются.
 * Папки или файла уже нет (удалили набор, генерацию или сам файл) — делать нечего.
 */
@Injectable()
export class DeleteRunFilesUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(runId: string, fileIds: readonly string[]): Promise<void> {
    if (fileIds.length === 0) return;

    const files = (await this.resultRuns.findFiles(runId)).filter(({ id }) => fileIds.includes(id));

    // Сначала файлы: если хранилище подведёт, опись останется и удаление можно повторить
    await this.storage.delete(files.map(({ storageKey }) => storageKey));
    for (const { id } of files) await this.resultRuns.deleteFile(id);
  }
}
