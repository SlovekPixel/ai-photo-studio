const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Название запуска (генерации, добавления логотипа) — его присваивает бэкенд: «<ник>_<дд.мм.гггг>_<время
 * в секундах>», например maria_19.11.2026_1763551234. Дата — по часам сервера; секунды Unix делают
 * название уникальным.
 */
export const toRunName = (login: string, at: Date): string =>
  `${login}_${pad(at.getDate())}.${pad(at.getMonth() + 1)}.${at.getFullYear()}_${Math.floor(at.getTime() / 1000)}`;
