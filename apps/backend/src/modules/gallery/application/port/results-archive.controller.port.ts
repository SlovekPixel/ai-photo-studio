import type { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type { CreateResultsArchiveTicketType, ResultRunArchiveTicketType } from 'types/gallery';
import type { ResultRunArchiveQueryType } from '~/modules/gallery/domain/types/photo-set-params.type';

export interface IResultsArchiveControllerPort {
  createTicket(
    body: CreateResultsArchiveTicketType,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType>;
  getArchive(query: ResultRunArchiveQueryType, response: Response): Promise<StreamableFile>;
}
