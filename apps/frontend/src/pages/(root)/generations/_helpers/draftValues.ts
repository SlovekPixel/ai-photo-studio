import type { FormInstance } from 'antd';
import type { GenerationDraftType } from '~/helpers/generationDraft';

/** Фото, отправленные из галереи, → начальные значения полей формы сценария. */
export const draftValues = (draft: GenerationDraftType): Record<string, unknown> => {
  const photoIds = draft.photos.map(({ id }) => id);
  const mixed = draft.photos.some(({ setId }) => setId !== draft.setId);

  switch (draft.slot) {
    case 'set':
      return {
        setId: draft.setId,
        photoIds: mixed ? undefined : photoIds,
        sourcePhotoIds: mixed ? photoIds : undefined,
      };
    case 'firstSet':
      return {
        firstSetId: draft.setId,
        firstPhotoIds: mixed ? undefined : photoIds,
        firstSourcePhotoIds: mixed ? photoIds : undefined,
      };
    case 'secondSet':
      return {
        secondSetId: draft.setId,
        secondPhotoIds: mixed ? undefined : photoIds,
        secondSourcePhotoIds: mixed ? photoIds : undefined,
      };
    case 'baseImage':
      return { baseImage: draft.photos[0] };
    case 'images':
      return { image1: draft.photos[0], image2: draft.photos[1] };
  }
};

export const PICKED_PHOTOS_FIELDS = {
  setId: { scoped: 'photoIds', mixed: 'sourcePhotoIds' },
  firstSetId: { scoped: 'firstPhotoIds', mixed: 'firstSourcePhotoIds' },
  secondSetId: { scoped: 'secondPhotoIds', mixed: 'secondSourcePhotoIds' },
} as const;

export const resetPickedPhotos = (form: FormInstance, changed: Record<string, unknown>) => {
  for (const [setField, { scoped, mixed }] of Object.entries(PICKED_PHOTOS_FIELDS)) {
    if (setField in changed) {
      form.setFieldValue(scoped, undefined);
      if (!changed[setField]) form.setFieldValue(mixed, undefined);
    }
    if (mixed in changed && !changed[mixed]) form.setFieldValue(setField, undefined);
  }
};
