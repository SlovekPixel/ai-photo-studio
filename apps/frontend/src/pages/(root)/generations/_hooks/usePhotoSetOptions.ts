import { useRequest } from 'ahooks';
import { useMemo } from 'react';
import type { PhotoSetType } from 'types/gallery';
import { getPhotoSets } from '../_api';

const EMPTY: PhotoSetType[] = [];

/** Наборы галереи для форм: по пути — подкатегория, папка, название. */
export const usePhotoSetOptions = (ready: boolean) => {
  const { data, loading } = useRequest(getPhotoSets, {
    ready,
    // набор могли загрузить в соседней вкладке, пока здесь заполняли форму
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const sets = useMemo(
    () =>
      (data?.items ?? EMPTY).toSorted((a, b) =>
        a.path.join('/').localeCompare(b.path.join('/'), 'ru'),
      ),
    [data],
  );

  return { sets, loading };
};
