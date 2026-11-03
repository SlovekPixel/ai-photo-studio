const UNITS = ['Б', 'КБ', 'МБ', 'ГБ'] as const;

/** Размер по-русски: 512 Б, 12,3 КБ, 1,5 МБ, 10 ГБ. */
export const formatBytes = (bytes: number): string => {
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }

  return `${value.toLocaleString('ru-RU', { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${UNITS[unit]}`;
};
