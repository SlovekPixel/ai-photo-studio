import { useRequest } from 'ahooks';
import { isLogoPhotoResolutionSupported, logoPhotoResolutionError } from 'constants/logo-overlay';
import { useEffect, useRef } from 'react';
import type { RejectedPhotoType } from 'types/gallery';
import {
  type LogoSelectionType,
  logoSelectionError,
  toLogoSelection,
} from '../_helpers/logoSelection';
import { readLogoPhotoSize } from '../_helpers/readLogoPhotoSize';

const PARALLEL_PHOTO_CHECKS = 4;

export interface CheckedLogoSelectionType extends LogoSelectionType {
  invalidPhotos: RejectedPhotoType[];
}

const checkSelection = async (
  selected: File[],
  signal: AbortSignal,
): Promise<CheckedLogoSelectionType> => {
  const selection = toLogoSelection(selected);
  const invalidPhotos: RejectedPhotoType[] = [];
  if (logoSelectionError(selection)) return { ...selection, invalidPhotos };

  const files: File[] = [];
  for (let start = 0; start < selection.files.length; start += PARALLEL_PHOTO_CHECKS) {
    signal.throwIfAborted();
    const batch = selection.files.slice(start, start + PARALLEL_PHOTO_CHECKS);
    const errors = await Promise.all(
      batch.map(async (file) => {
        try {
          const { width, height } = await readLogoPhotoSize(file, signal);
          return isLogoPhotoResolutionSupported(width, height)
            ? null
            : logoPhotoResolutionError(width, height);
        } catch {
          return 'Не удалось прочитать изображение';
        }
      }),
    );
    signal.throwIfAborted();

    batch.forEach((file, index) => {
      const reason = errors[index];
      if (reason) invalidPhotos.push({ name: file.webkitRelativePath || file.name, reason });
      else files.push(file);
    });
  }

  return { ...selection, files, invalidPhotos };
};

export const useLogoPhotoSelection = () => {
  const controller = useRef<AbortController>(null);
  const { data, loading, run, cancel, mutate } = useRequest(checkSelection, {
    manual: true,
    onError: () => undefined,
  });
  useEffect(() => () => controller.current?.abort(), []);

  const clear = () => {
    cancel();
    controller.current?.abort();
    mutate(undefined);
  };
  const choose = (files: File[]) => {
    clear();
    const next = new AbortController();
    controller.current = next;
    run(files, next.signal);
  };

  return { selection: data, checking: loading, choose, clear };
};
