import type { DiskUploadType } from 'types/yandex-disk';
import { create } from 'zustand';

export const isUploadActive = ({ status }: DiskUploadType) =>
  status === 'queued' || status === 'running';

interface DiskUploadsStore {
  /** Выгрузки, ход которых показан в этой вкладке, по ID. */
  uploads: Record<string, DiskUploadType>;
  /** Уведомление о ходе закрыли: до конца выгрузки оно не появится, итог — покажется. */
  hidden: Record<string, true>;
  /** Только что начатая выгрузка — её ход показывается сразу. */
  track: (upload: DiskUploadType) => void;
  /**
   * Свежий список с бэкенда: отслеживаемые обновляются, идущие добавляются — начатые в другой вкладке
   * или до перезагрузки страницы. Закончившиеся раньше не всплывают заново.
   */
  sync: (uploads: DiskUploadType[]) => void;
  /** Закрыли уведомление: о закончившейся выгрузке — забыть, об идущей — скрыть до итога. */
  dismiss: (id: string) => void;
  /** Вышли из приложения — выгрузки прежнего пользователя забываются. */
  reset: () => void;
}

/** Идёт ли своя выгрузка: пока идёт, новую не начать — у пользователя одна за раз. */
export const selectHasActiveUpload = (state: Pick<DiskUploadsStore, 'uploads'>) =>
  Object.values(state.uploads).some(isUploadActive);

/** Выгрузки на Яндекс Диск, за ходом которых следит сайт: кнопка выгрузки начинает, уведомления показывают. */
export const useDiskUploadsStore = create<DiskUploadsStore>()((set) => ({
  uploads: {},
  hidden: {},
  track: (upload) => set((state) => ({ uploads: { ...state.uploads, [upload.id]: upload } })),
  sync: (fresh) =>
    set((state) => {
      const uploads = { ...state.uploads };
      const hidden = { ...state.hidden };

      for (const upload of fresh) {
        if (!uploads[upload.id] && !isUploadActive(upload)) continue;

        uploads[upload.id] = upload;
        // итог скрытой выгрузки показывается
        if (!isUploadActive(upload)) delete hidden[upload.id];
      }

      return { uploads, hidden };
    }),
  dismiss: (id) =>
    set((state) => {
      const upload = state.uploads[id];
      if (upload && isUploadActive(upload)) return { hidden: { ...state.hidden, [id]: true } };

      const uploads = { ...state.uploads };
      delete uploads[id];

      return { uploads };
    }),
  reset: () => set({ uploads: {}, hidden: {} }),
}));
