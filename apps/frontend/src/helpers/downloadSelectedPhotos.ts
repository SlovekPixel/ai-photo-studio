import { saveBlob } from './saveBlob';

const INDIVIDUAL_FILE_LIMIT = 4;

export interface DownloadablePhotoType {
  id: string;
  name: string;
  path: string;
}

export type LoadDownloadPhotoType = (path: string, signal: AbortSignal) => Promise<Blob>;

export const downloadSelectedPhotos = async (
  photos: DownloadablePhotoType[],
  loadFile: LoadDownloadPhotoType,
  downloadArchive: (fileIds: string[]) => Promise<void>,
): Promise<void> => {
  if (photos.length === 0) return;
  if (photos.length > INDIVIDUAL_FILE_LIMIT) {
    await downloadArchive(photos.map(({ id }) => id));
    return;
  }

  const { signal } = new AbortController();
  const blobs = await Promise.all(photos.map(({ path }) => loadFile(path, signal)));
  photos.forEach(({ name }, index) => saveBlob(blobs[index]!, name.split('/').at(-1)!));
};
