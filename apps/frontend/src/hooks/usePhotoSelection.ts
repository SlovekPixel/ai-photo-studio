import { useMemoizedFn } from 'ahooks';
import { useMemo, useState } from 'react';

/** Что можно выбрать галочкой: фото набора, результат генерации. */
export interface SelectablePhotoType {
  id: string;
  name: string;
}

export interface PhotoSelectionType<T extends SelectablePhotoType> {
  /** Выбрано хоть одно фото — клик по фото выбирает, а не открывает его. */
  active: boolean;
  isSelected: (photo: T) => boolean;
  toggle: (photo: T) => void;
}

interface SelectionStateType {
  scope: string | null;
  ids: ReadonlySet<string>;
}

const NOTHING: ReadonlySet<string> = new Set();

/**
 * Выбранные фото — на удаление, скачивание или в генерацию. Выбор свой у каждого просмотра (scope — набор,
 * генерация): открыли другой — начинается заново. Удалённые фото из выбора выпадают сами.
 */
export const usePhotoSelection = <T extends SelectablePhotoType>(
  scope: string | null,
  photos: T[],
) => {
  const [state, setState] = useState<SelectionStateType>({ scope, ids: NOTHING });
  const ids = state.scope === scope ? state.ids : NOTHING;
  // в порядке показа, а не выбора: в том же порядке фото уйдут в генерацию и в архив
  const selected = useMemo(() => photos.filter(({ id }) => ids.has(id)), [photos, ids]);

  const toggle = useMemoizedFn((photo: T) => {
    const next = new Set(ids);
    if (!next.delete(photo.id)) next.add(photo.id);

    setState({ scope, ids: next });
  });
  const setGroupSelected = useMemoizedFn((group: readonly T[], checked: boolean) => {
    setState((previous) => {
      const next = new Set(previous.scope === scope ? previous.ids : NOTHING);
      for (const { id } of group) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return { scope, ids: next };
    });
  });
  const isSelected = useMemoizedFn((photo: T) => ids.has(photo.id));
  const selectAll = useMemoizedFn(() =>
    setState({ scope, ids: new Set(photos.map(({ id }) => id)) }),
  );
  const clear = useMemoizedFn(() => setState({ scope, ids: NOTHING }));

  return {
    selected,
    active: selected.length > 0,
    isSelected,
    toggle,
    setGroupSelected,
    selectAll,
    clear,
  };
};
