import type { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import type {
  DeleteLogoFilesType,
  LogoArchiveTicketRequestType,
  LogoPhotosResultType,
  LogoRunDetailsType,
  LogoRunsListType,
  LogoRunType,
  LogoStorageResultType,
} from 'types/logo-overlay';
import type { ResultRunArchiveQueryType } from '~/modules/gallery/domain/types/photo-set-params.type';
import type {
  LogoFileParamType,
  LogoRunParamType,
} from '~/modules/logo-overlay/domain/types/logo-params.type';

/** Файл multipart-формы, как его отдаёт multer (хранение в памяти). */
export interface UploadedLogoPhotoType {
  originalname: string;
  buffer: Buffer;
}

export interface ILogoRunsControllerPort {
  getRuns(user: AuthUserType): Promise<LogoRunsListType>;
  createRun(user: AuthUserType, response: Response): Promise<LogoRunType>;
  getRun(param: LogoRunParamType, user: AuthUserType): Promise<LogoRunDetailsType>;
  addPhotos(
    param: LogoRunParamType,
    files: UploadedLogoPhotoType[] | undefined,
    user: AuthUserType,
    response: Response,
  ): Promise<LogoPhotosResultType>;
  getFile(
    param: LogoFileParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<StreamableFile>;
  deleteFiles(
    param: LogoRunParamType,
    body: DeleteLogoFilesType,
    user: AuthUserType,
    response: Response,
  ): Promise<LogoStorageResultType>;
  finishRun(param: LogoRunParamType, user: AuthUserType): Promise<void>;
  deleteRun(
    param: LogoRunParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<LogoStorageResultType>;
  createArchiveTicket(
    param: LogoRunParamType,
    body: LogoArchiveTicketRequestType,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType>;
  getArchive(
    param: LogoRunParamType,
    query: ResultRunArchiveQueryType,
    response: Response,
  ): Promise<StreamableFile>;
}
