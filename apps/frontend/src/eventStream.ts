import type { ErrorResponseType } from 'types/errors';
import { PREFIX_URL, refreshAccessToken } from '~/apiInstance';
import { useAuthStore } from '~/pages/(auth)/_store';

export interface ServerSentEvent {
  event: string;
  data: string;
}

/** Поток не открылся: HTTP-статус и текст ошибки бэкенда. */
export class EventStreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'EventStreamError';
  }
}

/** Одно событие: поля event и data; комментарии (пинг сервера) и id пропускаются. */
const parseEventBlock = (block: string): ServerSentEvent | null => {
  let event = 'message';
  const data: string[] = [];

  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue;

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');

    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }

  return data.length > 0 ? { event, data: data.join('\n') } : null;
};

/** Разбирает text/event-stream на события по мере прихода — куски сети режут события где угодно. */
export async function* parseEventStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ServerSentEvent> {
  const reader = body.getReader();
  // stream: true — символ UTF-8, разрезанный между кусками, собирается, а не портится
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;

      buffer += decoder.decode(value, { stream: true }).replaceAll('\r\n', '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const event = parseEventBlock(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        if (event) yield event;
        boundary = buffer.indexOf('\n\n');
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

const readErrorMessage = async (response: Response): Promise<string> => {
  const body = (await response.json().catch(() => null)) as Partial<ErrorResponseType> | null;

  return typeof body?.message === 'string'
    ? body.message
    : `${response.status} ${response.statusText}`;
};

/**
 * GET-поток Server-Sent Events с access-токеном. Не через ky: его хуки клонируют ответ,
 * и непрочитанная копия копила бы в памяти весь поток. На 401 токен обновляется один раз,
 * как в apiInstance. Сервер закрывает поток не позже срока токена — переподключается вызывающий.
 */
export const openEventStream = async (
  path: string,
  signal: AbortSignal,
): Promise<AsyncGenerator<ServerSentEvent>> => {
  const request = () =>
    fetch(`${PREFIX_URL}/${path}`, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${useAuthStore.getState().accessToken ?? ''}`,
      },
      cache: 'no-store',
      signal,
    });

  let response = await request();
  if (response.status === 401) {
    await refreshAccessToken();
    response = await request();
  }

  if (!response.ok || !response.body)
    throw new EventStreamError(response.status, await readErrorMessage(response));

  return parseEventStream(response.body);
};
