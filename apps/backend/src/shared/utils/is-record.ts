/** Обычный объект (не массив и не null) — для разбора ответов внешних API без схемы. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
