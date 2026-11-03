import { useBlobUrl } from '~/hooks/useBlobUrl';
import { getFileBlob } from '../_api';

/** Object URL фото набора или результата для <img>: файл приходит fetch'ем с access-токеном. */
export const usePhotoUrl = (filesPath: string, photoId: string | undefined) => {
  const path = photoId ? `${filesPath}/${photoId}` : null;

  return useBlobUrl(path, (signal) => getFileBlob(path!, signal));
};
