import { randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  ARCHIVE_TICKET_BYTES,
  ARCHIVE_TICKET_TTL_MS,
} from '~/modules/gallery/application/constants/result-archive';
import {
  ARCHIVE_TICKETS_STORE_PORT,
  type IArchiveTicketsStorePort,
} from '~/modules/gallery/application/ports/archive-tickets-store.port';
import { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';

/**
 * Пропуск на архив выбранных результатов любых генераций — например, из ленты последних генераций.
 * Скачать может любой вошедший; всё, что проверяется заранее, проверяется здесь.
 */
@Injectable()
export class CreateResultsArchiveTicketUseCase {
  constructor(
    private readonly pickFiles: PickResultFilesUseCase,
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
  ) {}

  async execute(
    fileIds: readonly string[],
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    const { missingIds } = await this.pickFiles.execute(fileIds);
    // выбранный результат успели удалить — архив без него был бы не тем, что выбрали
    if (missingIds.length > 0) throw new NotFoundException(GALLERY_MESSAGES.resultFileNotFound);

    const ticket = randomBytes(ARCHIVE_TICKET_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + ARCHIVE_TICKET_TTL_MS);
    await this.tickets.save(
      ticket,
      { scope: 'files', login: user.login, fileIds: [...new Set(fileIds)] },
      expiresAt,
    );

    return { ticket, expiresAt: expiresAt.toISOString() };
  }
}
