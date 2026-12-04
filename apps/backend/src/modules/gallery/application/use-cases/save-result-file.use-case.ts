import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import { toResultFileName } from '~/modules/gallery/domain/rules/result-run.rule';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';

const resultsSetGoneError = () =>
  new ErrorWithDetails({
    status: HttpStatus.NOT_FOUND,
    message: GALLERY_MESSAGES.resultsSetGone,
    details: GALLERY_MESSAGES.resultsSetGoneDetails,
  });

/**
 * Результат генерации — в её папку в results/ набора (нужен modules/generations).
 * Сначала опись с проверкой места, потом файл; не записался файл — убирается и опись.
 */
@Injectable()
export class SaveResultFileUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /**
   * name — путь внутри папки генерации: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png».
   * Возвращает ID сохранённого результата — по нему история генераций показывает файл.
   */
  async execute(
    runId: string,
    name: string,
    data: Buffer,
    sourceFolder?: string,
    adaptiveSourceFolder?: string,
  ): Promise<string> {
    const fileName = toResultFileName(name);
    if (!fileName)
      throw new ErrorWithDetails({ message: GALLERY_MESSAGES.resultBadName, details: name });

    const mimeType = detectImageMimeType(data);
    if (!mimeType)
      throw new ErrorWithDetails({
        status: HttpStatus.BAD_GATEWAY,
        message: GALLERY_MESSAGES.resultNotImage,
        details: fileName,
      });

    const run = await this.resultRuns.findById(runId);
    if (!run) throw resultsSetGoneError();

    const storageKey = `${run.storagePrefix}/${fileName}`;
    const file = await this.resultRuns.addFile(
      runId,
      {
        name: fileName,
        storageKey,
        mimeType,
        size: data.length,
        sourceFolder,
        adaptiveSourceFolder,
      },
      PHOTO_STORAGE_LIMIT_BYTES,
    );

    if (file === 'run-not-found') throw resultsSetGoneError();
    if (file === 'name-taken')
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GALLERY_MESSAGES.resultNameTaken,
        details: fileName,
      });
    if (file === 'storage-full')
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GALLERY_MESSAGES.resultsStorageFull,
        details: GALLERY_MESSAGES.resultsStorageFullDetails,
      });

    try {
      await this.storage.put(storageKey, data, mimeType);
    } catch (error) {
      await this.resultRuns.deleteFile(file.id);
      throw error;
    }

    return file.id;
  }
}
