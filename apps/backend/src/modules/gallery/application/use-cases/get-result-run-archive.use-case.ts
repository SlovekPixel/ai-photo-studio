import type { Readable } from 'node:stream';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { ZIP_MIME_TYPE } from '~/modules/gallery/application/constants/result-archive';
import { createArchiveTicketInvalidError } from '~/modules/gallery/application/errors/gallery-errors';
import {
  ARCHIVE_TICKETS_STORE_PORT,
  type IArchiveTicketsStorePort,
} from '~/modules/gallery/application/ports/archive-tickets-store.port';
import {
  PHOTO_SETS_REPOSITORY_PORT,
  type IPhotoSetsRepositoryPort,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import {
  type IZipArchivePort,
  ZIP_ARCHIVE_PORT,
} from '~/modules/gallery/application/ports/zip-archive.port';
import { toResultRunArchiveName } from '~/modules/gallery/domain/rules/result-run.rule';
import type { DownloadFileType } from '~/shared/http/file-response';

export interface ResultRunArchiveType extends DownloadFileType {
  /** Для журнала: что и кто скачал — по ссылке архив скачивается без access-токена. */
  setName: string;
  folder: string;
  filesCount: number;
  downloadedBy: string;
}

/**
 * Результаты генерации одним ZIP — все или выбранные, по одноразовому пропуску. Пути внутри архива — как
 * в папке генерации, изображений формы запуска в нём нет. Архив собирается на лету из файлов в хранилище.
 */
@Injectable()
export class GetResultRunArchiveUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
    @Inject(PHOTO_SETS_REPOSITORY_PORT)
    private readonly photoSets: IPhotoSetsRepositoryPort,
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    @Inject(ZIP_ARCHIVE_PORT)
    private readonly zip: IZipArchivePort,
  ) {}

  async execute(setId: string, runId: string, ticket: string): Promise<ResultRunArchiveType> {
    const grant = await this.tickets.consume(ticket);
    if (!grant || grant.scope !== 'run' || grant.setId !== setId || grant.runId !== runId)
      throw createArchiveTicketInvalidError();

    const [set, run, allFiles] = await Promise.all([
      this.photoSets.findById(setId),
      this.resultRuns.findById(runId),
      this.resultRuns.findFiles(runId),
    ]);
    // пока пропуск шёл до браузера, набор или генерацию могли удалить
    if (!set || !run || run.setId !== setId)
      throw new NotFoundException(GALLERY_MESSAGES.runNotFound);

    const picked = grant.fileIds && new Set(grant.fileIds);
    const files = picked ? allFiles.filter(({ id }) => picked.has(id)) : allFiles;
    // выбранные результаты удалили, пока пропуск шёл до браузера
    if (files.length === 0) throw new NotFoundException(GALLERY_MESSAGES.runEmpty);

    const archive = await this.zip.create(
      files.map((file) => ({
        path: file.name,
        size: file.size,
        modifiedAt: file.createdAt,
        open: () => this.open(file.storageKey),
      })),
    );

    return {
      file: {
        name: toResultRunArchiveName(run.name, set.name, run.folder),
        mimeType: ZIP_MIME_TYPE,
        size: archive.size,
      },
      content: archive.content,
      setName: set.name,
      folder: run.folder,
      filesCount: files.length,
      downloadedBy: grant.login,
    };
  }

  private async open(storageKey: string): Promise<Readable> {
    const content = await this.storage.read(storageKey);
    if (content) return content;

    this.logger.warn(`Результат есть в описи, но не в хранилище: ${storageKey}`);
    throw new NotFoundException(GALLERY_MESSAGES.photoFileMissing);
  }
}
