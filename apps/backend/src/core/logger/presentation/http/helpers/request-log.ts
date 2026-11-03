import type { Response } from 'express';

// Запись журнала о запросе делает HttpLoggerMiddleware по событию finish —
// комментарий обработчик оставляет ей в response.locals заранее.
const LOG_COMMENT_KEY = 'logComment';

/**
 * Комментарий к записи журнала о текущем запросе. Успешный запрос попадает в журнал,
 * только если подписан: так туда идут заметные действия, а не чтение списков и пинги.
 */
export const setLogComment = (response: Response, comment: string): void => {
  response.locals[LOG_COMMENT_KEY] = comment;
};

export const getLogComment = (response: Response): string | undefined => {
  const comment: unknown = response.locals[LOG_COMMENT_KEY];

  return typeof comment === 'string' ? comment : undefined;
};
