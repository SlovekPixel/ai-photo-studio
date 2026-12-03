import type { GenerationInputFieldName } from 'constants/generations';
import type { GenerationSourceType } from 'types/generations';

/** Фото набора на входе задачи. Имя набора — на момент запуска: набор потом могут удалить. */
export const toPhotoSource = (photo: {
  id: string;
  name: string;
  setId: string;
  setName: string;
  sourceFolder?: string;
}): GenerationSourceType => ({
  kind: 'photo',
  setId: photo.setId,
  setName: photo.setName,
  sourceFolder: photo.sourceFolder,
  photoId: photo.id,
  name: photo.name,
});

/** Изображение из формы запуска на входе задачи. */
export const toInputSource = (
  field: GenerationInputFieldName,
  sourceFolder?: string,
): GenerationSourceType => ({
  kind: 'input',
  sourceFolder,
  field,
});
