import type { FormInstance } from 'antd';
import type { GenerationDraftType } from '~/helpers/generationDraft';

/** Фото, отправленные из галереи, → начальные значения полей формы сценария. */
export const draftValues = (draft: GenerationDraftType | null): Record<string, unknown> => {
  if (!draft) return {};

  const photoIds = draft.photos.map(({ id }) => id);

  switch (draft.slot) {
    case 'set':
      return { setId: draft.setId, photoIds };
    case 'firstSet':
      return { firstSetId: draft.setId, firstPhotoIds: photoIds };
    case 'secondSet':
      return { secondSetId: draft.setId, secondPhotoIds: photoIds };
    case 'baseImage':
      return { baseImage: draft.photos[0] };
    case 'images':
      return { image1: draft.photos[0], image2: draft.photos[1] };
  }
};

const PICKED_PHOTOS_FIELDS: Record<string, string> = {
  setId: 'photoIds',
  firstSetId: 'firstPhotoIds',
  secondSetId: 'secondPhotoIds',
};

/** Сменили набор — отбор фото прежнего к нему не относится: генерация возьмёт весь новый набор. */
export const resetPickedPhotos = (form: FormInstance, changed: Record<string, unknown>) => {
  for (const [setField, pickedField] of Object.entries(PICKED_PHOTOS_FIELDS))
    if (setField in changed) form.setFieldValue(pickedField, undefined);
};
