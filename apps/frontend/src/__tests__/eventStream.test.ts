import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshAccessToken } from '~/apiInstance';
import { EventStreamError, openEventStream, parseEventStream } from '~/eventStream';
import { useAuthStore } from '~/pages/(auth)/_store';

vi.mock('~/apiInstance', () => ({
  PREFIX_URL: 'http://localhost/api',
  refreshAccessToken: vi.fn(),
}));

/** Поток из кусков байтов — так их режет сеть. */
const streamOf = (...chunks: (string | Uint8Array)[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks)
        controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk);
      controller.close();
    },
  });

const collect = async <T>(events: AsyncGenerator<T>) => {
  const result: T[] = [];
  for await (const event of events) result.push(event);

  return result;
};

describe('eventStream', () => {
  describe('parseEventStream', () => {
    it('Должен собирать события из кусков и пропускать пинг-комментарии', async () => {
      const bytes = new TextEncoder().encode('event: update\ndata: {"label":"обложка"}\n\n');
      // кириллица в UTF-8 — 2 байта: режем посреди символа
      const cut = bytes.indexOf(0xd0) + 1;

      const events = await collect(
        parseEventStream(
          streamOf(
            'event: snapshot\nid: 1\nda',
            'ta: {"a":1}\n\n: ping\n\n',
            bytes.slice(0, cut),
            bytes.slice(cut),
          ),
        ),
      );

      expect(events).toEqual([
        { event: 'snapshot', data: '{"a":1}' },
        { event: 'update', data: '{"label":"обложка"}' },
      ]);
    });

    it('Должен склеивать многострочные data и понимать CRLF', async () => {
      const events = await collect(
        parseEventStream(streamOf('data: first\r\ndata: second\r\n\r\n')),
      );

      expect(events).toEqual([{ event: 'message', data: 'first\nsecond' }]);
    });
  });

  describe('openEventStream', () => {
    const fetchMock = vi.fn<typeof fetch>();

    beforeEach(() => {
      fetchMock.mockReset();
      vi.stubGlobal('fetch', fetchMock);
      vi.mocked(refreshAccessToken).mockReset();
      useAuthStore.setState({ accessToken: 'expired' });
    });

    afterEach(() => vi.unstubAllGlobals());

    it('Должен открывать поток с access-токеном и обновлять его на 401', async () => {
      fetchMock
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(new Response(streamOf('data: ok\n\n'), { status: 200 }));
      vi.mocked(refreshAccessToken).mockImplementation(async () => {
        useAuthStore.setState({ accessToken: 'fresh' });

        return 'fresh';
      });

      const events = await collect(
        await openEventStream('generations/jobs/1/events', new AbortController().signal),
      );

      expect(events).toEqual([{ event: 'message', data: 'ok' }]);
      expect(refreshAccessToken).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[1]!;
      expect(url).toBe('http://localhost/api/generations/jobs/1/events');
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer fresh');
    });

    it('Должен отдавать статус и текст ошибки бэкенда, если поток не открылся', async () => {
      fetchMock.mockResolvedValue(
        Response.json({ statusCode: 404, message: 'Генерация не найдена' }, { status: 404 }),
      );

      const error = await openEventStream(
        'generations/jobs/1/events',
        new AbortController().signal,
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(EventStreamError);
      expect(error).toMatchObject({ status: 404, message: 'Генерация не найдена' });
    });
  });
});
