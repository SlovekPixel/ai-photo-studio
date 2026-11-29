import { IMAGE_EXTENSIONS } from 'constants/images';
import type { RejectedPhotoType } from 'types/gallery';

export interface PhotoFileSelectionType {
  files: File[];
  skipped: RejectedPhotoType[];
  nonImages: number;
}

const SYSTEM_FILES = new Set(['thumbs.db', 'desktop.ini']);
const PHOTO_EXTENSIONS = new Set<string>(IMAGE_EXTENSIONS);
const pathOf = (file: File) => file.webkitRelativePath || file.name;

export const toPhotoFileSelection = (
  selected: File[],
  maxSizeBytes: number,
  maxSizeMb: number,
): PhotoFileSelectionType => {
  const files: File[] = [];
  const skipped: RejectedPhotoType[] = [];
  let nonImages = 0;

  for (const file of selected) {
    const { name } = file;
    if (name.startsWith('.') || SYSTEM_FILES.has(name.toLowerCase())) continue;

    const dot = name.lastIndexOf('.');
    if (dot < 1 || !PHOTO_EXTENSIONS.has(name.slice(dot).toLowerCase())) nonImages++;
    else if (file.size === 0) skipped.push({ name, reason: 'Пустой файл' });
    else if (file.size > maxSizeBytes) skipped.push({ name, reason: `Больше ${maxSizeMb} МБ` });
    else files.push(file);
  }

  files.sort((a, b) => (pathOf(a) < pathOf(b) ? -1 : pathOf(a) > pathOf(b) ? 1 : 0));
  return { files, skipped, nonImages };
};
