import { Injectable } from '@nestjs/common';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import { toStoredPhotoName } from '~/modules/gallery/domain/rules/photo-file.rule';
import { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import type { DiskUploadRecordType } from '~/modules/yandex-disk/domain/types/disk-upload.type';

export type DiskUploadTargetType = Pick<DiskUploadRecordType, 'setId' | 'runId' | 'fileIds'>;

export interface DiskUploadFilesType {
  files: (ResultFileRecordType & { folder: string })[];
  /** Выбранные, которых уже нет. */
  missingIds: string[];
}

const withFolders = (run: ResultRunRecordType, files: ResultFileRecordType[]) => {
  const tool =
    run.workflow === 'nbp-funnel'
      ? 'Креативная воронка'
      : run.workflow === 'seedvr2-upscale'
        ? 'Апскейл'
        : GENERATION_WORKFLOW_TITLES[run.workflow];
  const localFolder = `${tool}/${toStoredPhotoName(run.name ?? '') || run.folder}`;
  return files.map((file) => ({ ...file, folder: file.sourceFolder ?? localFolder }));
};

/**
 * Что выгружать: результаты одной генерации (все или выбранные) или выбранные результаты разных — например,
 * из ленты последних генераций. Для каждого результата выбирается папка его исходного фото.
 */
@Injectable()
export class DiskUploadFilesService {
  constructor(
    private readonly pickRunFiles: PickResultRunFilesUseCase,
    private readonly pickFiles: PickResultFilesUseCase,
  ) {}

  async pick({ setId, runId, fileIds }: DiskUploadTargetType): Promise<DiskUploadFilesType> {
    if (setId && runId) {
      const { run, files, missingIds } = await this.pickRunFiles.execute(setId, runId, fileIds);
      return { files: withFolders(run, files), missingIds };
    }

    const { runs, missingIds } = await this.pickFiles.execute(fileIds ?? []);

    return { files: runs.flatMap(({ run, files }) => withFolders(run, files)), missingIds };
  }
}
