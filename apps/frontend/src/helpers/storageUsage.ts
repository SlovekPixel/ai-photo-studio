import type { StorageUsageType } from 'types/gallery';

/** С этой доли шкала желтеет: пора чистить галерею. */
const WARNING_PERCENT = 80;
/** С этой — краснеет: загрузки и результаты генераций вот-вот перестанут сохраняться. */
const CRITICAL_PERCENT = 95;

export type StorageLevelType = 'normal' | 'warning' | 'critical';

const toPercent = ({ usedBytes, limitBytes }: StorageUsageType) =>
  limitBytes > 0 ? (usedBytes / limitBytes) * 100 : 100;

/** Сколько процентов занято — для шкалы, не больше 100. */
export const getStoragePercent = (usage: StorageUsageType): number =>
  Math.min(100, Math.round(toPercent(usage)));

/** Насколько заполнено хранилище — по точной доле, а не по округлённым процентам. */
export const getStorageLevel = (usage: StorageUsageType): StorageLevelType => {
  const percent = toPercent(usage);

  if (percent >= CRITICAL_PERCENT) return 'critical';
  if (percent >= WARNING_PERCENT) return 'warning';

  return 'normal';
};

export const STORAGE_LEVEL_HINTS: Record<StorageLevelType, string | null> = {
  normal: null,
  warning: 'Место заканчивается — удалите ненужные фото, наборы или генерации в галерее',
  critical:
    'Место почти закончилось: загрузки и результаты генераций скоро перестанут сохраняться. Удалите ненужное в галерее',
};
