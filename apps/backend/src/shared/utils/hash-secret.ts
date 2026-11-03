import { createHash } from 'node:crypto';

/**
 * Хэш одноразового секрета (токена ссылки) для хранилища: сам секрет видит только тот, кому его выдали,
 * а утечка хранилища не даёт им воспользоваться. Секреты — 256 бит случайности, соль не нужна.
 */
export const hashSecret = (secret: string): string =>
  createHash('sha256').update(secret).digest('hex');
