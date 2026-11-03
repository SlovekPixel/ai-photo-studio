import type { UploadedFormFileType } from '~/modules/generations/application/port/generations.controller.port';
import type { UploadedImageType } from '~/modules/generations/domain/types/generation-input.type';

/** Первый файл поля формы → изображение для сценария. */
export const toUploadedImage = (
  files: UploadedFormFileType[] | undefined,
): UploadedImageType | undefined => {
  const file = files?.[0];

  return file && { originalName: file.originalname, mimeType: file.mimetype, data: file.buffer };
};
