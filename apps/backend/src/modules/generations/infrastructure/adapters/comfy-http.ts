import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import type { ComfyErrorCodeType } from '~/modules/generations/domain/errors/comfy.error';
import { isRecord } from '~/shared/utils/is-record';

/** Обычный запрос к ComfyUI — как в Python-версии. */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Загрузка и скачивание изображений: файлы в несколько мегабайт, а Cloud отвечает не сразу. */
export const TRANSFER_TIMEOUT_MS = 120_000;
/** Проверка доступности для экрана генерации. */
export const STATUS_CHECK_TIMEOUT_MS = 5_000;

/** Сервер не запущен или адрес неверный — повторять бесполезно. */
const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

interface ComfyRequestOptionsType {
  /** Кому запрос — для текста ошибки, например «Comfy Cloud». */
  target: string;
  timeoutMs: number;
  /** Остановка сервера. */
  signal?: AbortSignal;
  unavailableCode: Extract<ComfyErrorCodeType, 'cloud-unavailable'>;
}

export interface ComfyResponseType<T> {
  status: number;
  ok: boolean;
  headers: Headers;
  body: T;
}

/** Код сетевой ошибки: undici кладёт его в cause, при нескольких адресах — в AggregateError. */
const findErrorCode = (error: unknown): string | undefined => {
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

/** fetch с таймаутом. Сбой соединения и чтения тела — ComfyError; HTTP-статус разбирает вызывающий. */
const request = async <T>(
  url: string,
  init: RequestInit,
  { target, timeoutMs, signal, unavailableCode }: ComfyRequestOptionsType,
  read: (response: Response) => Promise<T>,
): Promise<ComfyResponseType<T>> => {
  const timeout = AbortSignal.timeout(timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      body: await read(response),
    };
  } catch (error) {
    // сервер останавливается — это не ошибка ComfyUI
    if (signal?.aborted) throw error;
    if (timeout.aborted)
      throw createComfyError('request-failed', `${target}: нет ответа за ${timeoutMs / 1000} с`);

    const code = findErrorCode(error);
    if (code && CONNECTION_ERROR_CODES.has(code))
      throw createComfyError(unavailableCode, `${target}: ${code}`);

    throw createComfyError(
      'request-failed',
      `${target}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

/** Тело — JSON, а если это не JSON, то начало текста: из него берётся текст ошибки. */
export const requestJson = (url: string, init: RequestInit, options: ComfyRequestOptionsType) =>
  request(url, init, options, async (response): Promise<unknown> => {
    const text = await response.text();

    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text.slice(0, 500);
    }
  });

export const requestBuffer = (url: string, init: RequestInit, options: ComfyRequestOptionsType) =>
  request(url, init, options, async (response) => Buffer.from(await response.arrayBuffer()));

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** Текст ошибки из тела ответа в любом из форматов ComfyUI и comfy.org. */
export const extractErrorText = (body: unknown): string | undefined => {
  if (typeof body === 'string') return asText(body);
  if (!isRecord(body)) return undefined;

  if (isRecord(body.error))
    return (
      [asText(body.error.message), asText(body.error.details)].filter(Boolean).join(': ') ||
      undefined
    );

  return (
    asText(body.error) ?? asText(body.message) ?? asText(body.detail) ?? asText(body.error_message)
  );
};

/** Почему ComfyUI не принял workflow (400 на /prompt): общая причина и ошибки по узлам. */
export const describeWorkflowRejection = (body: unknown): string => {
  const nodeErrors =
    isRecord(body) && isRecord(body.node_errors)
      ? Object.entries(body.node_errors).flatMap(([nodeId, node]) =>
          isRecord(node) && Array.isArray(node.errors)
            ? node.errors
                .filter(isRecord)
                .map(
                  (error) =>
                    `Узел ${nodeId}${asText(node.class_type) ? ` (${asText(node.class_type)})` : ''}: ` +
                    [asText(error.message), asText(error.details)].filter(Boolean).join(' — '),
                )
            : [],
        )
      : [];

  return (
    [extractErrorText(body), ...nodeErrors].filter(Boolean).join('\n') ||
    'ComfyUI не объяснил причину'
  );
};
