import { Injectable, NotFoundException } from '@nestjs/common';
import type { StartDiskUploadType, DiskUploadPreviewType } from 'types/yandex-disk';
import { YANDEX_DISK_MESSAGES } from '~/modules/yandex-disk/application/constants/yandex-disk-messages';
import { toDiskFolderPath } from '~/modules/yandex-disk/domain/rules/disk-path.rule';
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

  async preview(target: StartDiskUploadType): Promise<DiskUploadPreviewType> {
    const files = await this.requireFiles(target);
    const folders = [...new Set(files.map(({ folder }) => toDiskFolderPath(folder)))].sort();
    return { folders, count: files.length };
  }

  async requireFiles({ setId, runId, fileIds }: StartDiskUploadType) {
    const { files, missingIds } = await this.pick({
      setId: setId ?? null,
      runId: runId ?? null,
      fileIds: fileIds ? [...new Set(fileIds)] : null,
    });
    if (missingIds.length > 0) throw new NotFoundException(YANDEX_DISK_MESSAGES.resultNotFound);
    return files;
  }

  async pick({ setId, runId, fileIds }: DiskUploadTargetType): Promise<DiskUploadFilesType> {
    if (setId && runId) {
      const { run, files, missingIds } = await this.pickRunFiles.execute(setId, runId, fileIds);
      return { files: withFolders(run, files), missingIds };
    }

    const { runs, missingIds } = await this.pickFiles.execute(fileIds ?? []);

    return { files: runs.flatMap(({ run, files }) => withFolders(run, files)), missingIds };
  }
}
