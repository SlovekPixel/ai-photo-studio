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
  type IZipArchivePort,
  ZIP_ARCHIVE_PORT,
} from '~/modules/gallery/application/ports/zip-archive.port';
import { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import {
  RESULTS_ARCHIVE_NAME,
  toResultRunArchiveName,
  toResultRunLabel,
} from '~/modules/gallery/domain/rules/result-run.rule';
import type { DownloadFileType } from '~/shared/http/file-response';

export interface ResultsArchiveType extends DownloadFileType {
  /** Для журнала: что и кто скачал — по ссылке архив скачивается без access-токена. */
  runsCount: number;
  filesCount: number;
  downloadedBy: string;
}

/**
 * Выбранные результаты любых генераций одним ZIP, по одноразовому пропуску. Из одной генерации — как её
 * архив: пути и имя те же; из нескольких — у каждой генерации своя папка по её названию.
 */
@Injectable()
export class GetResultsArchiveUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
    private readonly pickFiles: PickResultFilesUseCase,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    @Inject(ZIP_ARCHIVE_PORT)
    private readonly zip: IZipArchivePort,
  ) {}

  async execute(ticket: string): Promise<ResultsArchiveType> {
    const grant = await this.tickets.consume(ticket);
    if (!grant || grant.scope !== 'files') throw createArchiveTicketInvalidError();

    // удалённые, пока пропуск шёл до браузера, просто не попадут в архив
    const { runs } = await this.pickFiles.execute(grant.fileIds);
    if (runs.length === 0) throw new NotFoundException(GALLERY_MESSAGES.pickedResultsGone);

    const single = runs.length === 1 ? runs[0]! : null;
    const labels = new Set<string>();
    const entries = runs.flatMap(({ run, setName, files }) => {
      // две генерации с одинаковым названием — вторая с папкой генерации в имени
      let label = toResultRunLabel(run.name, setName, run.folder);
      if (labels.has(label)) label = `${label}_${run.folder}`;
      labels.add(label);

      return files.map((file) => ({
        path: single ? file.name : `${label}/${file.name}`,
        size: file.size,
        modifiedAt: file.createdAt,
        open: () => this.open(file.storageKey),
      }));
    });
    const archive = await this.zip.create(entries);

    return {
      file: {
        name: single
          ? toResultRunArchiveName(single.run.name, single.setName, single.run.folder)
          : RESULTS_ARCHIVE_NAME,
        mimeType: ZIP_MIME_TYPE,
        size: archive.size,
      },
      content: archive.content,
      runsCount: runs.length,
      filesCount: entries.length,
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
