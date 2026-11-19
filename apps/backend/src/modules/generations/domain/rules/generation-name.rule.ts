const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Название генерации — её присваивает бэкенд при запуске: «<ник>_<дд.мм.гггг>_<время в секундах>»,
 * например maria_19.11.2026_1763551234. Дата — по часам сервера; секунды Unix делают название уникальным:
 * у пользователя одна генерация за раз.
 */
export const toGenerationName = (login: string, at: Date): string =>
  `${login}_${pad(at.getDate())}.${pad(at.getMonth() + 1)}.${at.getFullYear()}_${Math.floor(at.getTime() / 1000)}`;
