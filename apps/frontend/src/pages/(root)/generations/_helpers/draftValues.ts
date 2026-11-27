import type { FormInstance } from 'antd';
import type { GenerationDraftType } from '~/helpers/generationDraft';

/** Фото, отправленные из галереи, → начальные значения полей формы сценария. */
export const draftValues = (draft: GenerationDraftType | null): Record<string, unknown> => {
  if (!draft) return {};

  const photoIds = draft.photos.map(({ id }) => id);
  const mixed = draft.photos.some(({ setId }) => setId !== draft.setId);

  switch (draft.slot) {
    case 'set':
      return { setId: draft.setId, [mixed ? 'sourcePhotoIds' : 'photoIds']: photoIds };
    case 'firstSet':
      return {
        firstSetId: draft.setId,
        [mixed ? 'firstSourcePhotoIds' : 'firstPhotoIds']: photoIds,
      };
    case 'secondSet':
      return {
        secondSetId: draft.setId,
        [mixed ? 'secondSourcePhotoIds' : 'secondPhotoIds']: photoIds,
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

/** Сменили набор — отбор фото прежнего к нему не относится: генерация возьмёт весь новый набор. */
export const resetPickedPhotos = (form: FormInstance, changed: Record<string, unknown>) => {
  for (const [setField, { scoped }] of Object.entries(PICKED_PHOTOS_FIELDS))
    if (setField in changed) form.setFieldValue(scoped, undefined);
};
