import { isRecord } from '~/shared/utils/is-record';

/** Сервер не запущен, адрес неверный или сети нет — повторять сразу бесполезно. */
const CONNECTION_ERROR_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** Код сетевой ошибки fetch: undici кладёт его в cause, при нескольких адресах — в AggregateError. */
export const findErrorCode = (error: unknown): string | undefined => {
  const queue: unknown[] = [error];

  for (let checked = 0; checked < 6 && queue.length > 0; checked++) {
    const current = queue.shift();
    if (!isRecord(current) && !(current instanceof Error)) continue;

    const { code, cause, errors } = current as {
      code?: unknown;
      cause?: unknown;
      errors?: unknown;
    };
    if (typeof code === 'string') return code;

    queue.push(cause, ...(Array.isArray(errors) ? errors : []));
  }

  return undefined;
};

/** Не удалось даже соединиться — код из CONNECTION_ERROR_CODES; undefined — сбой другого рода. */
export const findConnectionErrorCode = (error: unknown): string | undefined => {
  const code = findErrorCode(error);

  return code && CONNECTION_ERROR_CODES.has(code) ? code : undefined;
};

export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
