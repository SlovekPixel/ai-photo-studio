import { useInterval, useLatest, useMemoizedFn } from 'ahooks';
import { App } from 'antd';
import { useEffect } from 'react';
import { getDiskUploads } from '~/stores/diskUploadsApi';
import { selectHasActiveUpload, useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { toUploadNotice } from './diskUploadNotice';

/** Как часто сверять ход, пока есть идущие выгрузки. */
const POLLING_INTERVAL_MS = 2_000;

/**
 * Уведомления о выгрузках на Яндекс Диск — на любой странице. При входе подхватывает идущие:
 * начатые до перезагрузки страницы или в другой вкладке. Пока что-то идёт — сверяет ход с бэкендом.
 */
export const DiskUploadsTracker = () => {
  const { notification } = App.useApp();
  const uploads = useDiskUploadsStore((state) => state.uploads);
  const hidden = useDiskUploadsStore((state) => state.hidden);
  const sync = useDiskUploadsStore((state) => state.sync);
  const dismiss = useDiskUploadsStore((state) => state.dismiss);
  const reset = useDiskUploadsStore((state) => state.reset);
  const hasActive = useDiskUploadsStore(selectHasActiveUpload);
  // для очистки при уходе: она должна сработать один раз, а не при каждой смене выгрузок
  const latestUploads = useLatest(uploads);
  const latestNotification = useLatest(notification);

  const refresh = useMemoizedFn(async () => {
    try {
      sync((await getDiskUploads()).items);
    } catch {
      // следующая сверка догонит
    }
  });

  useEffect(() => {
    void refresh();
  }, [refresh]);
  // вышли из приложения — уведомления и выгрузки прежнего пользователя не остаются следующему
  useEffect(
    () => () => {
      for (const id of Object.keys(latestUploads.current)) latestNotification.current.destroy(id);
      reset();
    },
    [latestUploads, latestNotification, reset],
  );
  useInterval(refresh, hasActive ? POLLING_INTERVAL_MS : undefined);

  useEffect(() => {
    for (const upload of Object.values(uploads)) {
      if (hidden[upload.id]) continue;

      // тот же key — antd обновляет открытое уведомление, а не добавляет новое
      notification.open({
        key: upload.id,
        ...toUploadNotice(upload),
        duration: false,
        onClose: () => dismiss(upload.id),
      });
    }
  }, [uploads, hidden, notification, dismiss]);

  return null;
};
