import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { ResultFileDeletionResultType } from 'types/gallery';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  toPhotoSet,
  toResultRun,
  toStorageUsage,
} from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  type IPhotoSetsRepositoryPort,
  PHOTO_SETS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import { canDeleteResultRun } from '~/modules/gallery/domain/rules/photo-set-access.rule';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

export interface DeletedResultFileType {
  /** Для журнала: что и из какой генерации удалено. */
  file: ResultFileRecordType;
  run: ResultRunRecordType;
  setName: string;
  result: ResultFileDeletionResultType;
}

/**
 * Один результат генерации — файл и опись; место в хранилище освобождается, архив собирается уже без него.
 * Удаляют автор генерации и администратор — как и генерацию целиком. В истории генераций задача
 * остаётся, но файла у неё больше нет.
 */
@Injectable()
export class DeleteResultFileUseCase {
  constructor(
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  async execute(
    setId: string,
    runId: string,
    fileId: string,
    user: AuthUserType,
  ): Promise<DeletedResultFileType> {
    const [run, file] = await Promise.all([
      this.resultRuns.findById(runId),
      this.resultRuns.findFile(runId, fileId),
    ]);
    if (!run || run.setId !== setId) throw new NotFoundException(GALLERY_MESSAGES.runNotFound);
    if (!canDeleteResultRun(user, run))
      throw new ForbiddenException(GALLERY_MESSAGES.notRunManager);
    if (!file) throw new NotFoundException(GALLERY_MESSAGES.resultFileNotFound);

    // Сначала файл: если хранилище подведёт, результат останется и удаление можно повторить
    await this.storage.delete([file.storageKey]);
    await this.resultRuns.deleteFile(file.id);

    const [set, current, usedBytes] = await Promise.all([
      this.photoSets.findById(setId),
      this.resultRuns.findById(runId),
      this.photoSets.getUsedBytes(),
    ]);
    // пока удалялся файл, набор удалили — вместе с генерацией
    if (!set || !current) throw new NotFoundException(GALLERY_MESSAGES.runNotFound);

    return {
      file,
      run: current,
      setName: set.name,
      result: {
        run: toResultRun(current, user),
        set: toPhotoSet(set, user),
        usage: toStorageUsage(usedBytes),
      },
    };
  }
}
