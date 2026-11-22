import type { GenerationWorkflowName } from 'constants/generations';

/** Куда на форме генерации встают фото, отобранные в галерее. */
export type GenerationSlotName = 'set' | 'firstSet' | 'secondSet' | 'baseImage' | 'images';

export interface GenerationSlotType {
  slot: GenerationSlotName;
  label: string;
  /** Сколько фото поле принимает; нет — сколько угодно. */
  maxPhotos?: number;
}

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
  'nbp-funnel-adaptive': [
    { slot: 'firstSet', label: 'Набор 1' },
    { slot: 'secondSet', label: 'Набор 2' },
  ],
  'gpt-funnel-adaptive': [
    { slot: 'firstSet', label: 'Набор 1' },
    { slot: 'secondSet', label: 'Набор 2' },
  ],
  'seedream-funnel-adaptive': [
    { slot: 'firstSet', label: 'Набор 1' },
    { slot: 'secondSet', label: 'Набор 2' },
  ],
  'nbp-funnel': [{ slot: 'images', label: 'Изображения', maxPhotos: 2 }],
  'seedvr2-upscale': [{ slot: 'set', label: 'Набор' }],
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

/** Черновик едет на страницу генерации в state навигации: в адресе тысяча ID не поместится. */
export interface GenerationDraftStateType {
  generationDraft: GenerationDraftType;
}

/** Черновик из state навигации — если он для этого сценария. */
export const readGenerationDraft = (
  state: unknown,
  workflow: GenerationWorkflowName,
): GenerationDraftType | null => {
  const draft = (state as Partial<GenerationDraftStateType> | null)?.generationDraft;

  return draft?.workflow === workflow ? draft : null;
};
