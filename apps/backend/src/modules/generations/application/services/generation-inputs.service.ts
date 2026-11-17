import { extname } from 'node:path';
import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import { GetResultFileSourceUseCase } from '~/modules/gallery/application/use-cases/get-result-file-source.use-case';
import type {
  PhotoSetSourcesType,
  ResultFileSourceType,
} from '~/modules/gallery/domain/types/result-run.type';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';
import type { ComfyImageUploadType } from '~/modules/generations/domain/types/comfy.type';
import type { UploadedImageType } from '~/modules/generations/domain/types/generation-input.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';

interface PhotoSetMessagesType {
  notFound: string;
  empty: string;
}

export const PHOTO_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.setNotFound,
  empty: GENERATIONS_MESSAGES.setEmpty,
};

export const FIRST_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.firstSetNotFound,
  empty: GENERATIONS_MESSAGES.firstSetEmpty,
};

export const SECOND_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.secondSetNotFound,
  empty: GENERATIONS_MESSAGES.secondSetEmpty,
};

/** Фото набора со «стволом» имени: по нему называются результаты NBP и папки адаптива. */
export type SourcePhotoType = PhotoSetSourcesType['photos'][number] & { stem: string };

export interface SourceSetType {
  id: string;
  name: string;
  photos: SourcePhotoType[];
}

/** Проверки входа — как require_* в Python-версии. Ошибки — 400 с понятным текстом. */
@Injectable()
export class GenerationInputsService {
  constructor(
    private readonly getPhotoSetSources: GetPhotoSetSourcesUseCase,
    private readonly getResultFileSource: GetResultFileSourceUseCase,
  ) {}

  /** Набор с фото — исходники генерации. */
  async requirePhotoSet(setId: string, messages: PhotoSetMessagesType): Promise<SourceSetType> {
    const set = await this.getPhotoSetSources.execute(setId);

    if (!set) throw new BadRequestException(messages.notFound);
    if (set.photos.length === 0) throw new BadRequestException(messages.empty);

    return {
      id: set.id,
      name: set.name,
      photos: set.photos.map((photo) => ({
        ...photo,
        stem: photo.name.slice(0, photo.name.length - extname(photo.name).length),
      })),
    };
  }

  /** Набор только для результатов — может быть и пустым. */
  async requireResultsSet(setId: string): Promise<{ id: string; name: string }> {
    const set = await this.getPhotoSetSources.execute(setId);
    if (!set) throw new BadRequestException(GENERATIONS_MESSAGES.resultsSetNotFound);

    return { id: set.id, name: set.name };
  }

  /** Результат генерации, который правится, — с папкой, куда ляжет правка. */
  async requireResultFile(runId: string, fileId: string): Promise<ResultFileSourceType> {
    const source = await this.getResultFileSource.execute(runId, fileId);

    if (source === 'run-not-found')
      throw new ErrorWithDetails({
        status: HttpStatus.BAD_REQUEST,
        message: GENERATIONS_MESSAGES.editRunNotFound,
        details: GENERATIONS_MESSAGES.editRunNotFoundDetails,
      });
    if (source === 'file-not-found')
      throw new ErrorWithDetails({
        status: HttpStatus.BAD_REQUEST,
        message: GENERATIONS_MESSAGES.editFileNotFound,
        details: GENERATIONS_MESSAGES.editFileNotFoundDetails,
      });

    return source;
  }

  /** Загруженное изображение с уникальным именем — под ним оно ляжет во входную папку ComfyUI. */
  requireImage(image: UploadedImageType | undefined, missingMessage: string): ComfyImageUploadType {
    if (!image) throw new BadRequestException(missingMessage);

    const mimeType = detectImageMimeType(image.data);
    if (!mimeType) throw new BadRequestException(GENERATIONS_MESSAGES.notAnImage);

    return { fileName: buildInputImageName(mimeType), mimeType, data: image.data };
  }
}
