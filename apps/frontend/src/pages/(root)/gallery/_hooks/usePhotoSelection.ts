import { useMemoizedFn } from 'ahooks';
import { useMemo, useState } from 'react';
import type { PhotoType } from 'types/gallery';

interface SelectionStateType {
  scope: string | null;
  ids: ReadonlySet<string>;
}

const NOTHING: ReadonlySet<string> = new Set();

/**
 * Выбранные фото — на удаление или в генерацию. Выбор свой у каждого просмотра (scope — набор или его
 * генерация): открыли другой — начинается заново. Удалённые фото из выбора выпадают сами.
 */
export const usePhotoSelection = (scope: string | null, photos: PhotoType[]) => {
  const [state, setState] = useState<SelectionStateType>({ scope, ids: NOTHING });
  const ids = state.scope === scope ? state.ids : NOTHING;
  // в порядке набора, а не выбора: в том же порядке фото уйдут и в генерацию
  const selected = useMemo(() => photos.filter(({ id }) => ids.has(id)), [photos, ids]);

  const toggle = useMemoizedFn((photo: PhotoType) => {
    const next = new Set(ids);
    if (!next.delete(photo.id)) next.add(photo.id);

    setState({ scope, ids: next });
  });
  const isSelected = useMemoizedFn((photo: PhotoType) => ids.has(photo.id));
  const selectAll = useMemoizedFn(() =>
    setState({ scope, ids: new Set(photos.map(({ id }) => id)) }),
  );
  const clear = useMemoizedFn(() => setState({ scope, ids: NOTHING }));

  return { selected, active: selected.length > 0, isSelected, toggle, selectAll, clear };
};
