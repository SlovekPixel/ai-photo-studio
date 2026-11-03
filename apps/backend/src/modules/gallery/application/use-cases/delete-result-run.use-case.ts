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
 * Папка генерации целиком: её результаты в results/ набора и изображения формы запуска.
 * Нужен modules/generations — генерацию удаляют из истории вместе с тем, что она сохранила.
 * Папки нет (набор уже удалён или генерация не начиналась) — делать нечего.
 */
@Injectable()
export class DeleteResultRunUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(runId: string): Promise<void> {
    const run = await this.resultRuns.findById(runId);
    if (!run) return;

    // Сначала файлы: если хранилище подведёт, опись останется и удаление можно повторить
    await this.storage.delete(await this.resultRuns.findInputKeys(runId));
    await this.storage.deleteByPrefix(run.storagePrefix);
    await this.resultRuns.delete(runId);
  }
}
