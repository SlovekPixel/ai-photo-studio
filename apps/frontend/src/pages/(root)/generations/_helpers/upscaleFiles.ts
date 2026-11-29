import { PHOTO_MAX_SIZE_BYTES, PHOTO_MAX_SIZE_MB } from 'constants/gallery';
import { toPhotoFileSelection } from '~/helpers/photoFileSelection';

const nameKey = (name: string) => name.normalize('NFC').toLowerCase();

export const toUpscaleSelection = (files: File[]) => {
  const selection = toPhotoFileSelection(files, PHOTO_MAX_SIZE_BYTES, PHOTO_MAX_SIZE_MB);
  const reserved = new Set(selection.files.map(({ name }) => nameKey(name)));
  const seen = new Map<string, number>();

  return {
    ...selection,
    // В разных подпапках могут лежать одноимённые снимки. Набор галереи хранит файлы без подпапок.
    files: selection.files.map((file) => {
      const key = nameKey(file.name);
      let suffix = seen.get(key);
      if (suffix === undefined) {
        seen.set(key, 2);
        return file;
      }

      const dot = file.name.lastIndexOf('.');
      const stem = file.name.slice(0, dot);
      const extension = file.name.slice(dot);
      let name: string;
      do {
        name = `${stem}_${suffix++}${extension}`;
      } while (reserved.has(nameKey(name)));
      seen.set(key, suffix);
      reserved.add(nameKey(name));
      return new File([file], name, { type: file.type, lastModified: file.lastModified });
    }),
  };
};
