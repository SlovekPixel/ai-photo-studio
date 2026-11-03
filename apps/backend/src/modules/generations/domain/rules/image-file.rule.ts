import { randomUUID } from 'node:crypto';
import type { ImageMimeType } from 'constants/images';

const EXTENSION_BY_MIME_TYPE: Record<ImageMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const pad = (value: number) => String(value).padStart(2, '0');

/** Уникальное имя во входной папке ComfyUI — input_<дата>_<время>_<id>, как в Python-версии. */
export const buildInputImageName = (
  mimeType: ImageMimeType,
  now = new Date(),
  id = randomUUID(),
): string => {
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  return `input_${date}_${time}_${id.slice(0, 8)}.${EXTENSION_BY_MIME_TYPE[mimeType]}`;
};
