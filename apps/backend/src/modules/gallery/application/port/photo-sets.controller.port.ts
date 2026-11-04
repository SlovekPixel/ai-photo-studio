import type { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type {
  CopyPhotosType,
  CreatePhotoSetType,
  PhotoDeletionResultType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotosUploadResultType,
  ResultFileDeletionResultType,
  ResultRunArchiveTicketType,
  ResultRunDetailsType,
  StorageUsageType,
} from 'types/gallery';
import type {
  PhotoParamType,
  PhotoSetIdParamType,
  ResultFileParamType,
  ResultRunArchiveQueryType,
  ResultRunParamType,
} from '~/modules/gallery/domain/types/photo-set-params.type';

/** Файл multipart-формы, как его отдаёт multer (хранение в памяти). */
export interface UploadedPhotoFileType {
  originalname: string;
  buffer: Buffer;
}

export interface IPhotoSetsControllerPort {
  getPhotoSets(user: AuthUserType): Promise<PhotoSetsListType>;
  getStorageUsage(): Promise<StorageUsageType>;
  create(body: CreatePhotoSetType, user: AuthUserType, response: Response): Promise<PhotoSetType>;
  getPhotoSet(params: PhotoSetIdParamType, user: AuthUserType): Promise<PhotoSetDetailsType>;
  uploadPhotos(
    params: PhotoSetIdParamType,
    files: UploadedPhotoFileType[] | undefined,
    user: AuthUserType,
  ): Promise<PhotosUploadResultType>;
  getPhotoFile(params: PhotoParamType, response: Response): Promise<StreamableFile>;
  deletePhoto(
    params: PhotoParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<PhotoDeletionResultType>;
  copyPhotos(
    params: PhotoSetIdParamType,
    body: CopyPhotosType,
    user: AuthUserType,
  ): Promise<PhotosUploadResultType>;
  getResultRun(params: ResultRunParamType, user: AuthUserType): Promise<ResultRunDetailsType>;
  getResultFile(params: ResultFileParamType, response: Response): Promise<StreamableFile>;
  deleteResultFile(
    params: ResultFileParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<ResultFileDeletionResultType>;
  createResultRunArchiveTicket(
    params: ResultRunParamType,
    user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType>;
  getResultRunArchive(
    params: ResultRunParamType,
    query: ResultRunArchiveQueryType,
    response: Response,
  ): Promise<StreamableFile>;
  delete(params: PhotoSetIdParamType, user: AuthUserType, response: Response): Promise<void>;
}
