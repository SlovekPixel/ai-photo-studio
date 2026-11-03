import { useMemoizedFn } from 'ahooks';
import { useMemo, useState } from 'react';
import type { PhotoType } from 'types/gallery';

interface SelectionStateType {
  setId: string | null;
  ids: ReadonlySet<string>;
}

const NOTHING: ReadonlySet<string> = new Set();

/**
 * Отобранные фото набора — из них собирается новый набор. Отбор свой у каждого набора:
 * сменили набор — начинается заново. Удалённые фото из отбора выпадают сами.
 */
export const usePhotoSelection = (setId: string | null, photos: PhotoType[]) => {
  const [state, setState] = useState<SelectionStateType>({ setId, ids: NOTHING });
  const ids = state.setId === setId ? state.ids : NOTHING;
  // в порядке набора, а не отбора: так фото лягут и в новый набор
  const selected = useMemo(() => photos.filter(({ id }) => ids.has(id)), [photos, ids]);

  const toggle = useMemoizedFn((photo: PhotoType) => {
    const next = new Set(ids);
    if (!next.delete(photo.id)) next.add(photo.id);

    setState({ setId, ids: next });
  });
  const isSelected = useMemoizedFn((photo: PhotoType) => ids.has(photo.id));
  const selectAll = useMemoizedFn(() =>
    setState({ setId, ids: new Set(photos.map(({ id }) => id)) }),
  );
  const clear = useMemoizedFn(() => setState({ setId, ids: NOTHING }));

  return { selected, isSelected, toggle, selectAll, clear };
};
