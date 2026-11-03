import type { GenerationInputFieldName } from 'constants/generations';
import type { GenerationSourceType } from 'types/generations';

/** Фото набора на входе задачи. Имя набора — на момент запуска: набор потом могут удалить. */
export const toPhotoSource = (
  set: { id: string; name: string },
  photo: { id: string; name: string },
): GenerationSourceType => ({
  kind: 'photo',
  setId: set.id,
  setName: set.name,
  photoId: photo.id,
  name: photo.name,
});

/** Изображение из формы запуска на входе задачи. */
export const toInputSource = (field: GenerationInputFieldName): GenerationSourceType => ({
  kind: 'input',
  field,
});
