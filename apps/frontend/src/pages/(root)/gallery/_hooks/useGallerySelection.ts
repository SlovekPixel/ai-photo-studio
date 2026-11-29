import { useMemoizedFn } from 'ahooks';
import type { GallerySectionName } from 'constants/gallery';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PhotoSetType, PhotoType } from 'types/gallery';
import type { GalleryPhotoRefType } from '~/helpers/generationDraft';

interface LibraryPhotoRefType extends GalleryPhotoRefType {
  // У записей прежних версий раздел можно определить по папке.
  section?: GallerySectionName;
}

const EMPTY: readonly LibraryPhotoRefType[] = [];

const isPhotoRef = (value: unknown): value is LibraryPhotoRefType =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  typeof value.id === 'string' &&
  'name' in value &&
  typeof value.name === 'string' &&
  'setId' in value &&
  typeof value.setId === 'string' &&
  (!('section' in value) || value.section === 'product' || value.section === 'wb');

const readSelection = (key: string): readonly LibraryPhotoRefType[] | undefined => {
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : EMPTY;
    return Array.isArray(value) ? value.filter(isPhotoRef) : EMPTY;
  } catch {
    return undefined;
  }
};

export const useGallerySelection = (
  userId: string,
  set: PhotoSetType | null,
  photos: readonly PhotoType[] | undefined,
  setsById: ReadonlyMap<string, PhotoSetType>,
  onSectionConflict: (section: GallerySectionName) => void,
) => {
  const setId = set?.id ?? null;
  const key = `ai-photo-studio:library-selection:v1:${userId}`;
  const [all, setAll] = useState(() => readSelection(key) ?? EMPTY);
  const latest = useRef(all);
  const storageWritable = useRef(true);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (
        !storageWritable.current ||
        event.storageArea !== localStorage ||
        (event.key !== key && event.key !== null)
      )
        return;
      const updated = readSelection(key);
      if (!updated) return;
      latest.current = updated;
      setAll(updated);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);

  const update = useMemoizedFn(
    (change: (previous: readonly LibraryPhotoRefType[]) => readonly LibraryPhotoRefType[]) => {
      const commit = () => {
        const previous =
          (storageWritable.current ? readSelection(key) : undefined) ?? latest.current;
        const next = change(previous);
        latest.current = next;
        setAll(next);
        if (!storageWritable.current || next === previous) return;

        try {
          if (next.length) localStorage.setItem(key, JSON.stringify(next));
          else localStorage.removeItem(key);
        } catch {
          storageWritable.current = false;
        }
      };

      // Читаем и записываем общий выбор внутри одной блокировки браузера.
      if (navigator.locks) void navigator.locks.request(key, commit).catch(commit);
      else commit();
    },
  );

  const ids = useMemo(
    () => new Set(all.filter((photo) => photo.setId === setId).map(({ id }) => id)),
    [all, setId],
  );
  const selected = useMemo(() => photos?.filter(({ id }) => ids.has(id)) ?? [], [photos, ids]);

  const sectionOf = (photo: LibraryPhotoRefType) =>
    setsById.get(photo.setId)?.section ?? photo.section;

  const updateFolder = (change: (selectedIds: Set<string>) => void) => {
    if (!set || !photos) return;
    const { id: folderId, section } = set;

    update((previous) => {
      const previousFolder = previous.filter((photo) => photo.setId === folderId);
      const ids = new Set(previousFolder.map(({ id }) => id));
      const previousCount = ids.size;
      change(ids);
      if (ids.size > previousCount) {
        const conflictingSection = previous
          .map(sectionOf)
          .find((pickedSection) => pickedSection && pickedSection !== section);
        if (conflictingSection) {
          onSectionConflict(conflictingSection);
          return previous;
        }
      }

      const next: LibraryPhotoRefType[] = photos.flatMap(({ id, name }) =>
        ids.delete(id) ? [{ id, name, setId: folderId, section }] : [],
      );
      // Другая вкладка могла выбрать фото, которых ещё нет в списке открытой папки.
      for (const photo of previousFolder) if (ids.has(photo.id)) next.push(photo);
      const index = previous.findIndex((photo) => photo.setId === folderId);
      const otherFolders = previous.filter((photo) => photo.setId !== folderId);
      return otherFolders.toSpliced(index === -1 ? otherFolders.length : index, 0, ...next);
    });
  };

  const forgetPhotos = useMemoizedFn((folderId: string, photoIds: readonly string[]) => {
    const removed = new Set(photoIds);
    update((previous) =>
      previous.filter(({ id, setId }) => setId !== folderId || !removed.has(id)),
    );
  });

  const reconcile = useMemoizedFn((folderId: string, loaded: readonly PhotoType[]) => {
    const picked = latest.current.filter((photo) => photo.setId === folderId);
    if (picked.length === 0) return;
    const available = new Set(loaded.map(({ id }) => id));
    const missing = picked.filter(({ id }) => !available.has(id));
    if (missing.length)
      forgetPhotos(
        folderId,
        missing.map(({ id }) => id),
      );
  });

  useEffect(() => {
    if (setId && photos) reconcile(setId, photos);
  }, [setId, photos, reconcile]);

  return {
    all,
    selected,
    active: selected.length > 0,
    isSelected: useMemoizedFn((photo: PhotoType) => ids.has(photo.id)),
    toggle: useMemoizedFn(({ id }: PhotoType) =>
      updateFolder((picked) => {
        if (!picked.delete(id)) picked.add(id);
      }),
    ),
    selectAll: () => updateFolder((picked) => photos?.forEach(({ id }) => picked.add(id))),
    clear: () => updateFolder((picked) => picked.clear()),
    clearAll: () => update(() => EMPTY),
    clearSection: (section: GallerySectionName) =>
      update((previous) => previous.filter((photo) => sectionOf(photo) !== section)),
    forgetPhotos,
    forgetSet: (folderId: string) =>
      update((previous) => previous.filter((photo) => photo.setId !== folderId)),
  };
};
