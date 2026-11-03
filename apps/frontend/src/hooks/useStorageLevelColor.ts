import { theme } from 'antd';
import type { StorageLevelType } from '~/helpers/storageUsage';

/** Цвет шкалы места из темы: обычный, жёлтый — пора чистить, красный — почти полно. */
export const useStorageLevelColor = (level: StorageLevelType): string => {
  const { token } = theme.useToken();

  if (level === 'critical') return token.colorError;
  if (level === 'warning') return token.colorWarning;

  return token.colorPrimary;
};
