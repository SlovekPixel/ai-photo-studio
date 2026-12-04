import type { GallerySectionName } from 'constants/gallery';
import { ADAPTIVE_SOURCE_SECTIONS, type GenerationWorkflowName } from 'constants/generations';

/** Куда на форме генерации встают фото, отобранные в галерее. */
export type GenerationSlotName = 'set' | 'firstSet' | 'secondSet' | 'baseImage' | 'images';

export interface GenerationSlotType {
  slot: GenerationSlotName;
  label: string;
  /** Сколько фото поле принимает; нет — сколько угодно. */
  maxPhotos?: number;
  section?: GallerySectionName;
}

const ADAPTIVE_SLOTS: GenerationSlotType[] = [
  { slot: 'firstSet', label: 'Набор 1', section: ADAPTIVE_SOURCE_SECTIONS.firstSet },
  { slot: 'secondSet', label: 'Набор 2', section: ADAPTIVE_SOURCE_SECTIONS.secondSet },
];

/** Поля форм, куда можно отправить отобранные фото, — у каждого сценария свои. */
export const GENERATION_SLOTS: Record<GenerationWorkflowName, GenerationSlotType[]> = {
  'nbp-covers': [
    { slot: 'set', label: 'Набор' },
    { slot: 'baseImage', label: 'Базовое изображение', maxPhotos: 1 },
  ],
  'gpt-covers': [
    { slot: 'set', label: 'Набор' },
    { slot: 'baseImage', label: 'Базовое изображение', maxPhotos: 1 },
  ],
  'seedream-covers': [
    { slot: 'set', label: 'Набор' },
    { slot: 'baseImage', label: 'Базовое изображение', maxPhotos: 1 },
  ],
  'nbp-funnel-adaptive': ADAPTIVE_SLOTS,
  'gpt-funnel-adaptive': ADAPTIVE_SLOTS,
  'seedream-funnel-adaptive': ADAPTIVE_SLOTS,
  'nbp-funnel': [{ slot: 'images', label: 'Изображения', maxPhotos: 2 }],
  'seedvr2-upscale': [],
};

export interface GalleryPhotoRefType {
  id: string;
  name: string;
  /** Набор фото — чтобы показать превью. */
  setId: string;
}

/** Фото, отобранные в галерее, и поле формы, куда они встают. */
export interface GenerationDraftType {
  workflow: GenerationWorkflowName;
  slot: GenerationSlotName;
  setId: string;
  photos: GalleryPhotoRefType[];
}
