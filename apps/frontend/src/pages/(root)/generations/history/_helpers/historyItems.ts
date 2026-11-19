import type { GenerationItemType } from 'types/generations';

/** Задача с номером в генерации, с 1: по нему её перезапускают. */
export type NumberedItemType = GenerationItemType & { number: number };

export const numberItems = (items: readonly GenerationItemType[]): NumberedItemType[] =>
  items.map((item, index) => ({ ...item, number: index + 1 }));

/** Длительность генерации: «45 с», «3 мин 05 с», «1 ч 02 мин». */
export const formatDuration = (from: string, to: string): string => {
  const seconds = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');

  if (hours > 0) return `${hours} ч ${pad(minutes)} мин`;
  if (minutes > 0) return `${minutes} мин ${pad(seconds % 60)} с`;

  return `${seconds} с`;
};
