import { extname } from 'node:path';
import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { GALLERY_SECTION_TITLES, type GallerySectionName } from 'constants/gallery';
import { ADAPTIVE_SOURCE_SECTIONS } from 'constants/generations';
import {
  type GalleryPhotoType,
  GetGalleryPhotoUseCase,
} from '~/modules/gallery/application/use-cases/get-gallery-photo.use-case';
import { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import type { GalleryPhotoSourceType } from '~/modules/gallery/domain/types/result-run.type';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import type { GenerationPlanOptionsType } from '~/modules/generations/application/scenarios/generation-scenario.type';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';
import type { ComfyImageUploadType } from '~/modules/generations/domain/types/comfy.type';
import type { UploadedImageType } from '~/modules/generations/domain/types/generation-input.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';

interface PhotoSetMessagesType {
  notFound: string;
  empty: string;
  requiredSection?: { section: GallerySectionName; label: string };
}

export const PHOTO_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.setNotFound,
  empty: GENERATIONS_MESSAGES.setEmpty,
};

export const FIRST_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.firstSetNotFound,
  empty: GENERATIONS_MESSAGES.firstSetEmpty,
  requiredSection: { section: ADAPTIVE_SOURCE_SECTIONS.firstSet, label: 'Набор 1' },
};

export const SECOND_SET_MESSAGES: PhotoSetMessagesType = {
  notFound: GENERATIONS_MESSAGES.secondSetNotFound,
  empty: GENERATIONS_MESSAGES.secondSetEmpty,
  requiredSection: { section: ADAPTIVE_SOURCE_SECTIONS.secondSet, label: 'Набор 2' },
};

/** Фото набора со «стволом» имени: по нему называются результаты NBP и папки адаптива. */
export type SourcePhotoType = GalleryPhotoSourceType & { stem: string };

const withStem = (photo: GalleryPhotoSourceType): SourcePhotoType => ({
  ...photo,
  stem: photo.name.slice(0, photo.name.length - extname(photo.name).length),
});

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
    private readonly getGalleryPhoto: GetGalleryPhotoUseCase,
  ) {}

  /**
   * Набор с фото — исходники генерации. photoIds — отобранные в галерее: берутся только они,
   * в порядке набора; удалённые с тех пор пропускаются.
   */
  async requirePhotoSet(
    setId: string,
    messages: PhotoSetMessagesType,
    photoIds?: readonly string[],
    sourcePhotoIds?: readonly string[],
    { validatePhotoSections = true }: GenerationPlanOptionsType = {},
  ): Promise<SourceSetType> {
    const requiredSection = validatePhotoSections ? messages.requiredSection : undefined;
    const requireAllowedSection = ({
      section,
      sourceFolder,
    }: {
      section: GallerySectionName;
      sourceFolder?: string;
    }) => {
      if (requiredSection && (section !== requiredSection.section || !sourceFolder))
        throw new BadRequestException(
          `«${requiredSection.label}» принимает только фото из раздела «${GALLERY_SECTION_TITLES[requiredSection.section]}»`,
        );
    };
    if (sourcePhotoIds) {
      if (photoIds) throw new BadRequestException(GENERATIONS_MESSAGES.conflictingPhotoFilters);

      const ids = [...new Set(sourcePhotoIds)];
      const [set, photos] = await Promise.all([
        this.getPhotoSetSources.findSet(setId),
        this.getPhotoSetSources.findPickedPhotos(ids),
      ]);
      if (!set) throw new BadRequestException(messages.notFound);
      if (ids.length === 0 || photos.length !== ids.length)
        throw new BadRequestException(GENERATIONS_MESSAGES.mixedPhotosGone);
      requireAllowedSection(set);
      if (requiredSection) photos.forEach(requireAllowedSection);
      else if (
        validatePhotoSections &&
        photos.some(({ section }) => section !== photos[0]!.section)
      )
        throw new BadRequestException(GENERATIONS_MESSAGES.conflictingPhotoSections);

      const byId = new Map(photos.map((photo) => [photo.id, photo]));
      return { ...set, photos: ids.map((id) => withStem(byId.get(id)!)) };
    }

    const set = await this.getPhotoSetSources.execute(setId);
    if (!set) throw new BadRequestException(messages.notFound);

    const picked = photoIds ? new Set(photoIds) : null;
    const photos = picked ? set.photos.filter(({ id }) => picked.has(id)) : set.photos;
    if (photos.length === 0)
      throw new BadRequestException(
        picked ? GENERATIONS_MESSAGES.pickedPhotosGone : messages.empty,
      );

    requireAllowedSection(set);
    return {
      id: set.id,
      name: set.name,
      photos: photos.map((photo) =>
        withStem({ ...photo, setId: set.id, setName: set.name, sourceFolder: set.sourceFolder }),
      ),
    };
  }

  /** Набор только для результатов — может быть и пустым. */
  async requireResultsSet(setId: string): Promise<{ id: string; name: string }> {
    const set = await this.getPhotoSetSources.findSet(setId);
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
    if (!set || !photo)
      throw new BadRequestException(
        GENERATIONS_MESSAGES.rerunPhotoGone(source.name, source.setName),
      );

    return withStem({ ...photo, setId: set.id, setName: set.name, sourceFolder: set.sourceFolder });
  }

  /** Изображение формы, взятое из галереи вместо файла: фото ещё на месте. */
  async requireGalleryImage(photoId: string): Promise<GalleryPhotoType> {
    const photo = await this.getGalleryPhoto.execute(photoId);
    if (!photo)
      throw new ErrorWithDetails({
        status: HttpStatus.BAD_REQUEST,
        message: GENERATIONS_MESSAGES.galleryImageGone,
        details: GENERATIONS_MESSAGES.galleryImageGoneDetails,
      });

    return photo;
  }

  /** Загруженное изображение с уникальным именем — под ним оно ляжет во входную папку ComfyUI. */
  requireImage(image: UploadedImageType | undefined, missingMessage: string): ComfyImageUploadType {
    if (!image) throw new BadRequestException(missingMessage);

    const mimeType = detectImageMimeType(image.data);
    if (!mimeType) throw new BadRequestException(GENERATIONS_MESSAGES.notAnImage);

    return { fileName: buildInputImageName(mimeType), mimeType, data: image.data };
  }
}
