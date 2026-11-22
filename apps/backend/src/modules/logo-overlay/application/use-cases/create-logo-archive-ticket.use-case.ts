import { randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import {
  ARCHIVE_TICKET_BYTES,
  ARCHIVE_TICKET_TTL_MS,
} from '~/modules/gallery/application/constants/result-archive';
import {
  ARCHIVE_TICKETS_STORE_PORT,
  type IArchiveTicketsStorePort,
} from '~/modules/gallery/application/ports/archive-tickets-store.port';
import { LOGO_MESSAGES } from '~/modules/logo-overlay/application/constants/logo-overlay-messages';
import {
  type ILogoRunsRepositoryPort,
  LOGO_RUNS_REPOSITORY_PORT,
} from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';

/**
 * Пропуск на ZIP запуска — всех фото или выбранных. Браузер качает архив по обычной ссылке, а к ней не
 * приложить access-токен; всё, что проверяется заранее, проверяется здесь.
 */
@Injectable()
export class CreateLogoArchiveTicketUseCase {
  constructor(
    @Inject(LOGO_RUNS_REPOSITORY_PORT)
    private readonly runs: ILogoRunsRepositoryPort,
    @Inject(ARCHIVE_TICKETS_STORE_PORT)
    private readonly tickets: IArchiveTicketsStorePort,
    private readonly visibleRun: VisibleLogoRunService,
  ) {}

  async execute(
    runId: string,
    fileIds: readonly string[] | null,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    const run = await this.visibleRun.find(runId, user);
    const known = new Set((await this.runs.findFiles(run.id)).map(({ id }) => id));
    if (known.size === 0) throw new NotFoundException(LOGO_MESSAGES.runEmpty);

    const picked = fileIds && [...new Set(fileIds)];
    // выбранное фото успели удалить — архив без него был бы не тем, что выбрали
    if (picked?.some((id) => !known.has(id)))
      throw new NotFoundException(LOGO_MESSAGES.fileNotFound);

    const ticket = randomBytes(ARCHIVE_TICKET_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + ARCHIVE_TICKET_TTL_MS);
    await this.tickets.save(
      ticket,
      { scope: 'logo-run', runId: run.id, login: user.login, fileIds: picked },
      expiresAt,
    );

    return { ticket, expiresAt: expiresAt.toISOString() };
  }
}
