import type { Request } from 'express';

/** URL в журналах и ответах может содержать пропуск на архив или токен приглашения. */
export const getSafeRequestPath = ({ originalUrl }: Request): string =>
  originalUrl.split('?', 1)[0]!.replace(/^\/(api\/)?invite\/[^/]+/i, '/$1invite/***');
