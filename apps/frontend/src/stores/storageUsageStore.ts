import type { StorageUsageType } from 'types/gallery';
import { create } from 'zustand';
import { getStorageUsage } from './storageUsageApi';

interface StorageUsageStore {
  /** null — бэкенд ещё не ответил. */
  usage: StorageUsageType | null;
  setUsage: (usage: StorageUsageType) => void;
  /** Свежее число с бэкенда — когда место изменилось, а ответ его не принёс (удалили набор или генерацию). */
  refresh: () => Promise<void>;
}

/**
 * Занятое место в хранилище — общее для шапки и галереи: что галерея узнала после загрузки,
 * копирования или удаления, шапка показывает сразу, не дожидаясь своей сверки.
 */
export const useStorageUsageStore = create<StorageUsageStore>()((set) => ({
  usage: null,
  setUsage: (usage) => set({ usage }),
  refresh: async () => set({ usage: await getStorageUsage() }),
}));
