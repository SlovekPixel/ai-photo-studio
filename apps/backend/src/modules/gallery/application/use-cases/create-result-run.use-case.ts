import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { GenerationWorkflowName } from 'constants/generations';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import {
  toResultRunFolder,
  toResultRunPrefix,
} from '~/modules/gallery/domain/rules/result-run.rule';

export interface CreateResultRunInputType {
  /** ID генерации — он же ID папки с её результатами. */
  runId: string;
  /** Название генерации — им подписана папка в галерее и назван архив. */
  name: string | null;
  setId: string;
  workflow: GenerationWorkflowName;
  ownerId: string;
  ownerLogin: string;
  startedAt: Date;
}

// одна и та же секунда у двух генераций одного набора — редкость; больше попыток не нужно
const MAX_FOLDER_ATTEMPTS = 10;

/**
 * Папка для результатов генерации в results/ набора (нужен modules/generations). Уже есть — отдаёт её:
 * перезапуск задачи кладёт результат к исходной генерации. Пустую папку исходной генерации к тому времени
 * могли убрать — тогда она заводится заново под тем же ID и с тем же именем.
 */
@Injectable()
export class CreateResultRunUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  /** Имя созданной папки — его видно в ходе генерации. */
  async execute({
    runId,
    name,
    setId,
    workflow,
    ownerId,
    ownerLogin,
    startedAt,
  }: CreateResultRunInputType): Promise<string> {
    const set = await this.photoSets.findById(setId);
    if (!set) throw new NotFoundException(GALLERY_MESSAGES.resultsSetGone);

    // папка уже есть — в неё же пишет перезапуск задачи этой генерации
    const existing = await this.resultRuns.findById(runId);
    if (existing?.setId === setId) return existing.folder;

    for (let attempt = 1; attempt <= MAX_FOLDER_ATTEMPTS; attempt++) {
      const folder = toResultRunFolder(workflow, startedAt, attempt);
      const run = await this.resultRuns.create({
        id: runId,
        name,
        setId,
        folder,
        storagePrefix: toResultRunPrefix(set.storagePrefix, folder),
        workflow,
        ownerId,
        ownerLogin,
        createdAt: startedAt,
      });

      if (run === 'set-not-found') throw new NotFoundException(GALLERY_MESSAGES.resultsSetGone);
      if (run !== 'folder-taken') return run.folder;
    }

    throw new Error(`Нет свободного имени папки генерации после ${MAX_FOLDER_ATTEMPTS} попыток`);
  }
}
