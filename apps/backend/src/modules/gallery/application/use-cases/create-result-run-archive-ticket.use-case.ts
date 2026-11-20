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
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';

/**
 * Пропуск на скачивание архива результатов генерации — всех или выбранных. Скачать может любой вошедший —
 * как и посмотреть. Всё, что проверяется заранее, проверяется здесь: ошибку скачивания по ссылке
 * браузер толком не покажет.
 */
@Injectable()
export class CreateResultRunArchiveTicketUseCase {
  constructor(
    private readonly pickFiles: PickResultRunFilesUseCase,
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
  ) {}

  /** fileIds — только эти результаты; null — все. */
  async execute(
    setId: string,
    runId: string,
    fileIds: readonly string[] | null,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    const { missingIds } = await this.pickFiles.execute(setId, runId, fileIds);
    // выбранный результат успели удалить — архив без него был бы не тем, что выбрали
    if (missingIds.length > 0) throw new NotFoundException(GALLERY_MESSAGES.resultFileNotFound);

    const ticket = randomBytes(ARCHIVE_TICKET_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + ARCHIVE_TICKET_TTL_MS);
    await this.tickets.save(
      ticket,
      { scope: 'run', setId, runId, login: user.login, fileIds: fileIds && [...new Set(fileIds)] },
      expiresAt,
    );

    return { ticket, expiresAt: expiresAt.toISOString() };
  }
}
