import { useMemoizedFn, useRequest } from 'ahooks';
import type { PhotoSetType, ResultRunType } from 'types/gallery';
import { getPhotoSet } from '../_api';

/** Выбранный набор со списком фото. */
export const usePhotoSet = (id: string | null) => {
  const { data, loading, refresh, mutate } = useRequest(() => getPhotoSet(id!), {
    ready: id !== null,
    refreshDeps: [id],
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  /** Фото удалено: убрать его на месте, без перезапроса списка на тысячи фото. */
  const forgetPhoto = useMemoizedFn((photoId: string, set: PhotoSetType) =>
    mutate(
      (current) =>
        current && {
          ...current,
          ...set,
          photos: current.photos.filter((photo) => photo.id !== photoId),
        },
    ),
  );

  /** Удалён результат генерации: у неё новые числа, а без результатов её в галерее больше нет. */
  const updateRun = useMemoizedFn((run: ResultRunType, set: PhotoSetType) =>
    mutate(
      (current) =>
        current && {
          ...current,
          ...set,
          runs:
            run.filesCount === 0
              ? current.runs.filter(({ id }) => id !== run.id)
              : current.runs.map((known) => (known.id === run.id ? run : known)),
        },
    ),
  );

  // пока грузится другой набор, фото предыдущего не показываем
  return { photoSet: data?.id === id ? data : undefined, loading, refresh, forgetPhoto, updateRun };
};
