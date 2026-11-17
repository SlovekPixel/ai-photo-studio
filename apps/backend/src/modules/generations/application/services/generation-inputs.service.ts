import { extname } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import type { PhotoSetSourcesType } from '~/modules/gallery/domain/types/result-run.type';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';
import type { ComfyImageUploadType } from '~/modules/generations/domain/types/comfy.type';
import type { UploadedImageType } from '~/modules/generations/domain/types/generation-input.type';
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
  constructor(private readonly getPhotoSetSources: GetPhotoSetSourcesUseCase) {}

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

  /** Фото набора из задачи прошлой генерации — оно ещё в наборе (перезапуск задачи). */
  async requireSourcePhoto(source: {
    setId: string;
    setName: string;
    photoId: string;
    name: string;
  }): Promise<SourcePhotoType> {
    const set = await this.getPhotoSetSources.execute(source.setId);
    const photo = set?.photos.find(({ id }) => id === source.photoId);
    if (!photo)
      throw new BadRequestException(
        GENERATIONS_MESSAGES.rerunPhotoGone(source.name, source.setName),
      );

    return { ...photo, stem: photo.name.slice(0, photo.name.length - extname(photo.name).length) };
  }

  /** Загруженное изображение с уникальным именем — под ним оно ляжет во входную папку ComfyUI. */
  requireImage(image: UploadedImageType | undefined, missingMessage: string): ComfyImageUploadType {
    if (!image) throw new BadRequestException(missingMessage);

    const mimeType = detectImageMimeType(image.data);
    if (!mimeType) throw new BadRequestException(GENERATIONS_MESSAGES.notAnImage);

    return { fileName: buildInputImageName(mimeType), mimeType, data: image.data };
  }
}
