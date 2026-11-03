import { randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  ARCHIVE_TICKET_BYTES,
  ARCHIVE_TICKET_TTL_MS,
} from '~/modules/gallery/application/constants/result-archive';
import {
  ARCHIVE_TICKETS_STORE_PORT,
  type IArchiveTicketsStorePort,
} from '~/modules/gallery/application/ports/archive-tickets-store.port';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

/**
 * Пропуск на скачивание архива результатов генерации. Скачать может любой вошедший — как и посмотреть.
 * Всё, что проверяется заранее, проверяется здесь: ошибку скачивания по ссылке браузер толком не покажет.
 */
@Injectable()
export class CreateResultRunArchiveTicketUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
  ) {}

  async execute(
    setId: string,
    runId: string,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    const run = await this.resultRuns.findById(runId);
    if (!run || run.setId !== setId) throw new NotFoundException(GALLERY_MESSAGES.runNotFound);
    if (run.filesCount === 0) throw new NotFoundException(GALLERY_MESSAGES.runEmpty);
    if (!(await this.storage.isConfigured())) throw createStorageNotConfiguredError();

    const ticket = randomBytes(ARCHIVE_TICKET_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + ARCHIVE_TICKET_TTL_MS);
    await this.tickets.save(ticket, { setId, runId, login: user.login }, expiresAt);

    return { ticket, expiresAt: expiresAt.toISOString() };
  }
}
