import { useLatest } from 'ahooks';
import { type RefObject, useEffect } from 'react';
import { type LoadFileType, prefetchPhoto } from './photoPreload';

const listeners = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

const observeViewport = (target: Element, listener: (visible: boolean) => void) => {
  observer ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) listeners.get(target)?.(isIntersecting);
  });
  listeners.set(target, listener);
  observer.observe(target);
  return () => {
    listeners.delete(target);
    observer?.unobserve(target);
  };
};

/** У миниатюр есть запас до края экрана, оригиналы нужны только у уже видимых плиток. */
export const usePhotoPreload = (
  frameRef: RefObject<HTMLDivElement | null>,
  path: string | null,
  load: LoadFileType,
) => {
  const loadRef = useLatest(load);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !path || typeof IntersectionObserver === 'undefined') return;

    let cancel: (() => void) | undefined;
    const unobserve = observeViewport(frame, (visible) => {
      if (visible) {
        cancel ??= prefetchPhoto(path, loadRef.current);
      } else {
        cancel?.();
        cancel = undefined;
      }
    });
    return () => {
      unobserve();
      cancel?.();
    };
  }, [frameRef, path, loadRef]);
};
