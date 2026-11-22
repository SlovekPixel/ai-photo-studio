import type { Readable } from 'node:stream';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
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
import { toStoredPhotoName } from '~/modules/gallery/domain/rules/photo-file.rule';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import type { DownloadFileType } from '~/shared/http/file-response';

export interface LogoArchiveType extends DownloadFileType {
  /** Для журнала: что и кто скачал — по ссылке архив скачивается без access-токена. */
  runName: string;
  filesCount: number;
  downloadedBy: string;
}

/** Фото запуска одним ZIP по одноразовому пропуску; архив собирается на лету из файлов в хранилище. */
@Injectable()
export class GetLogoArchiveUseCase {
  private readonly logger = new Logger('LogoOverlay');

  constructor(
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    @Inject(ZIP_ARCHIVE_PORT)
    private readonly zip: IZipArchivePort,
  ) {}

  async execute(runId: string, ticket: string): Promise<LogoArchiveType> {
    const grant = await this.tickets.consume(ticket);
    if (!grant || grant.scope !== 'logo-run' || grant.runId !== runId)
      throw createArchiveTicketInvalidError();

    const run = await this.runs.findById(runId);
    // пока пропуск шёл до браузера, запуск могли удалить
    if (!run) throw new NotFoundException(LOGO_MESSAGES.runNotFound);

    const picked = grant.fileIds && new Set(grant.fileIds);
    const files = (await this.runs.findFiles(runId)).filter(({ id }) => !picked || picked.has(id));
    if (files.length === 0) throw new NotFoundException(LOGO_MESSAGES.runEmpty);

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
        name: `${toStoredPhotoName(run.name)}.zip`,
        mimeType: ZIP_MIME_TYPE,
        size: archive.size,
      },
      content: archive.content,
      runName: run.name,
      filesCount: files.length,
      downloadedBy: grant.login,
    };
  }

  private async open(storageKey: string): Promise<Readable> {
    const content = await this.storage.read(storageKey);
    if (content) return content;

    this.logger.warn(`Фото есть в описи, но не в хранилище: ${storageKey}`);
    throw new NotFoundException(LOGO_MESSAGES.fileMissing);
  }
}
