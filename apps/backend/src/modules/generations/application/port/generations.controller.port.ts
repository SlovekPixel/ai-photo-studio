import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type {
  CoversGenerationType,
  FunnelAdaptiveGenerationType,
  FunnelGenerationType,
  GenerationJobType,
  GenerationsStatusType,
  UpscaleGenerationType,
} from 'types/generations';

/** Файл multipart-формы, как его отдаёт multer (хранение в памяти). */
export interface UploadedFormFileType {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

/** Файлы формы по именам полей. */
export type UploadedFormFilesType = Partial<Record<string, UploadedFormFileType[]>>;

export interface IGenerationsControllerPort {
  getStatus(): Promise<GenerationsStatusType>;
  startNbpCovers(
    body: CoversGenerationType,
    files: UploadedFormFilesType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startNbpFunnelAdaptive(
    body: FunnelAdaptiveGenerationType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startNbpFunnel(
    body: FunnelGenerationType,
    files: UploadedFormFilesType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startGptCovers(
    body: CoversGenerationType,
    files: UploadedFormFilesType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startGptFunnelAdaptive(
    body: FunnelAdaptiveGenerationType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startSeedreamCovers(
    body: CoversGenerationType,
    files: UploadedFormFilesType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startSeedreamFunnelAdaptive(
    body: FunnelAdaptiveGenerationType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  startUpscale(
    body: UpscaleGenerationType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
}
