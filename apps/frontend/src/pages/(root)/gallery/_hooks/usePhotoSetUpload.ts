import { useMemoizedFn } from 'ahooks';
import { PHOTO_COPY_BATCH_MAX_FILES } from 'constants/gallery';
import { useEffect, useRef, useState } from 'react';
import type {
  PhotoSetType,
  PhotosUploadResultType,
  PhotoType,
  RejectedPhotoType,
  StorageUsageType,
} from 'types/gallery';
import { copyPhotos, createPhotoSet, deletePhotoSet, uploadPhotos } from '../_api';
import { toUploadBatches } from '../_helpers/folderSelection';

/** Откуда фото нового набора: папка с компьютера или отобранные фото другого набора. */
export type UploadActionType = 'upload' | 'copy';

export interface UploadProgressType {
  action: UploadActionType;
  setName: string;
  totalFiles: number;
  doneFiles: number;
  totalBytes: number;
  doneBytes: number;
}

export type UploadOutcomeType = 'done' | 'cancelled' | 'failed';

export interface UploadReportType {
  action: UploadActionType;
  /** null — в набор ничего не попало, и он удалён. */
  setId: string | null;
  setName: string;
  outcome: UploadOutcomeType;
  totalFiles: number;
  uploaded: number;
  rejected: RejectedPhotoType[];
}

interface UploadHandlersType {
  onSetChanged: (set: PhotoSetType, usage?: StorageUsageType) => void;
  onSetDeleted: (id: string) => void;
}

/** Часть фото: сколько их, сколько весят и как её отправить в набор. */
interface UploadBatchType {
  files: number;
  bytes: number;
  send: (setId: string, signal: AbortSignal) => Promise<PhotosUploadResultType>;
}

const bytesOf = (items: { size: number }[]) => items.reduce((sum, { size }) => sum + size, 0);

const toCopyBatches = (photos: PhotoType[]): PhotoType[][] =>
  Array.from({ length: Math.ceil(photos.length / PHOTO_COPY_BATCH_MAX_FILES) }, (_, index) =>
    photos.slice(index * PHOTO_COPY_BATCH_MAX_FILES, (index + 1) * PHOTO_COPY_BATCH_MAX_FILES),
  );

/**
 * Новый набор — из папки или из отобранных фото другого набора. Создаётся пустым, фото уходят
 * частями по очереди — так видно ход, а сбой одной части не губит уже готовое. Отмена прерывает текущую часть.
 */
export const usePhotoSetUpload = ({ onSetChanged, onSetDeleted }: UploadHandlersType) => {
  const [progress, setProgress] = useState<UploadProgressType | null>(null);
  const [report, setReport] = useState<UploadReportType | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  // ушли со страницы — загрузку некому показывать, прерываем
  useEffect(() => () => controllerRef.current?.abort(), []);

  /** Ошибка создания набора (название занято) — исключением: форма остаётся заполненной. */
  const run = async (
    action: UploadActionType,
    name: string,
    batches: UploadBatchType[],
  ): Promise<UploadReportType> => {
    setReport(null);
    const set = await createPhotoSet({ name });
    onSetChanged(set);

    const totalFiles = batches.reduce((sum, batch) => sum + batch.files, 0);
    const controller = new AbortController();
    controllerRef.current = controller;
    setProgress({
      action,
      setName: set.name,
      totalFiles,
      doneFiles: 0,
      totalBytes: batches.reduce((sum, batch) => sum + batch.bytes, 0),
      doneBytes: 0,
    });

    const rejected: RejectedPhotoType[] = [];
    let uploaded = 0;
    let outcome: UploadOutcomeType = 'done';

    try {
      for (const batch of batches) {
        const result = await batch.send(set.id, controller.signal);

        uploaded += result.uploaded.length;
        rejected.push(...result.rejected);
        onSetChanged(result.set, result.usage);
        setProgress(
          (current) =>
            current && {
              ...current,
              doneFiles: current.doneFiles + batch.files,
              doneBytes: current.doneBytes + batch.bytes,
            },
        );
      }
    } catch {
      // отмена тоже приходит исключением из fetch; текст ошибки сервера уже показал глобальный toast
      outcome = controller.signal.aborted ? 'cancelled' : 'failed';
    } finally {
      controllerRef.current = null;
      setProgress(null);
    }

    // пустой набор никому не нужен
    const removed =
      uploaded === 0 &&
      (await deletePhotoSet(set.id).then(
        () => true,
        () => false,
      ));
    if (removed) onSetDeleted(set.id);

    const finished: UploadReportType = {
      action,
      setId: removed ? null : set.id,
      setName: set.name,
      outcome,
      totalFiles,
      uploaded,
      rejected,
    };
    setReport(finished);

    return finished;
  };

  const start = useMemoizedFn((name: string, files: File[]) =>
    run(
      'upload',
      name,
      toUploadBatches(files).map((batch) => ({
        files: batch.length,
        bytes: bytesOf(batch),
        send: (setId, signal) => uploadPhotos(setId, batch, signal),
      })),
    ),
  );

  /** Копии отобранных фото — в новый набор, со своей папкой на сервере. */
  const startCopy = useMemoizedFn((name: string, sourceSetId: string, photos: PhotoType[]) =>
    run(
      'copy',
      name,
      toCopyBatches(photos).map((batch) => ({
        files: batch.length,
        bytes: bytesOf(batch),
        send: (setId, signal) =>
          copyPhotos(setId, { sourceSetId, photoIds: batch.map(({ id }) => id) }, signal),
      })),
    ),
  );

  const cancel = useMemoizedFn(() => controllerRef.current?.abort());
  const dismissReport = useMemoizedFn(() => setReport(null));

  return { progress, report, start, startCopy, cancel, dismissReport };
};
