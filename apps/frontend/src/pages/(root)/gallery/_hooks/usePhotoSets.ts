import { useMemoizedFn, useRequest } from 'ahooks';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { CategoryType, PhotoSetType, StorageUsageType } from 'types/gallery';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deletePhotoSet, getPhotoSets } from '../_api';

const EMPTY_USAGE: StorageUsageType = { usedBytes: 0, limitBytes: PHOTO_STORAGE_LIMIT_BYTES };
const EMPTY_SETS: PhotoSetType[] = [];
const EMPTY_CATEGORIES: CategoryType[] = [];

/**
 * Наборы и занятое место. После создания, загрузки и удаления список правится на месте, без перезапроса.
 * Место — в общем сторе: его же показывает шкала в шапке.
 */
export const usePhotoSets = () => {
  const usage = useStorageUsageStore((state) => state.usage) ?? EMPTY_USAGE;
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const refreshUsage = useStorageUsageStore((state) => state.refresh);

  const { data, loading, refresh, refreshAsync, mutate } = useRequest(getPhotoSets, {
    // наборы общие: другие пользователи могли загрузить новые, пока вкладка была в фоне
    refreshOnWindowFocus: true,
    onSuccess: (list) => setUsage(list.usage),
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  /** Новый набор — в список, известный — на своё место; usage — если бэкенд его прислал. */
  const upsert = useMemoizedFn((set: PhotoSetType, changedUsage?: StorageUsageType) => {
    mutate((current) => {
      const items = current?.items ?? [];
      const index = items.findIndex(({ id }) => id === set.id);

      return {
        items: index === -1 ? [...items, set] : items.with(index, set),
        categories: current?.categories ?? [],
        usage: changedUsage ?? current?.usage ?? EMPTY_USAGE,
        storageConfigured: current?.storageConfigured ?? true,
      };
    });
    if (changedUsage) setUsage(changedUsage);
  });

  /** Набора больше нет: убрать его из списка. */
  const forget = useMemoizedFn((id: string) => {
    mutate(
      (current) => current && { ...current, items: current.items.filter((set) => set.id !== id) },
    );
    // с набором ушли и результаты его генераций, а в объёме набора их нет — число берём у бэкенда
    refreshUsage().catch(() => undefined);
  });

  const remove = async (id: string) => {
    await deletePhotoSet(id);
    forget(id);
  };

  /**
   * Подкатегории меняются редко, а от них зависят и пути наборов —
   * после создания, переименования и удаления галерея перечитывается целиком.
   */
  const refreshAfterCategoryChange = useMemoizedFn(async () => {
    // подкатегория уже изменена — сбой перечитывания не должен выглядеть её ошибкой; toast уже показан
    await refreshAsync().catch(() => undefined);
  });

  return {
    sets: data?.items ?? EMPTY_SETS,
    categories: data?.categories ?? EMPTY_CATEGORIES,
    usage,
    // пока список не пришёл, предупреждение не показываем
    storageConfigured: data?.storageConfigured ?? true,
    // пока список не пришёл, папку из адреса не найти
    ready: data !== undefined || !loading,
    refresh,
    upsert,
    forget,
    remove,
    refreshAfterCategoryChange,
  };
};
