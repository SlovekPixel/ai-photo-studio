import { Injectable } from '@nestjs/common';
import { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type { ResultFileRecordType } from '~/modules/gallery/domain/types/result-run.type';
import type { DiskUploadRecordType } from '~/modules/yandex-disk/domain/types/disk-upload.type';

export type DiskUploadTargetType = Pick<DiskUploadRecordType, 'setId' | 'runId' | 'fileIds'>;

export interface DiskUploadFilesType {
  files: ResultFileRecordType[];
  /** Выбранные, которых уже нет. */
  missingIds: string[];
}

/**
 * Что выгружать: результаты одной генерации (все или выбранные) или выбранные результаты разных — например,
 * из ленты последних генераций. Файлы разных генераций ложатся в одну папку, повторы имён — с номером.
 */
@Injectable()
export class DiskUploadFilesService {
  constructor(
    private readonly pickRunFiles: PickResultRunFilesUseCase,
    private readonly pickFiles: PickResultFilesUseCase,
  ) {}

  async pick({ setId, runId, fileIds }: DiskUploadTargetType): Promise<DiskUploadFilesType> {
    if (setId && runId) return this.pickRunFiles.execute(setId, runId, fileIds);

    const { runs, missingIds } = await this.pickFiles.execute(fileIds ?? []);

    return { files: runs.flatMap(({ files }) => files), missingIds };
  }
}
