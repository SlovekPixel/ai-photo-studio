import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const FAKE_DISK_TOKEN = 'fake-disk-token';

interface FakeYandexDiskOptionsType {
  /** Сколько имён в странице содержимого папки: маленькая страница проверяет продолжение по offset. */
  pageSize?: number;
}

const DISK_PREFIX = 'disk:/';

const send = (response: ServerResponse, status: number, body?: unknown) => {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(body === undefined ? undefined : JSON.stringify(body));
};

const sendError = (response: ServerResponse, status: number, error: string, message: string) =>
  send(response, status, { error, message, description: message });

const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/**
 * Яндекс Диск на локальном порту — ровно те ответы, что разбирает адаптер: создание папки, её содержимое
 * страницами, ссылка на загрузку и PUT по ней. Без токена или с чужим — 401, как у настоящего API.
 * Файлы и папки — по пути от корня Диска: «ai_photo_studio/Обложки/a.png».
 */
export const startFakeYandexDisk = async ({ pageSize = 1000 }: FakeYandexDiskOptionsType = {}) => {
  const files = new Map<string, Buffer>();
  const folders = new Set<string>();
  const state = {
    token: FAKE_DISK_TOKEN,
    /** HTTP-статус ссылки на загрузку пути — например 507, когда кончилось место; null — как обычно. */
    failUpload: (_path: string): number | null => null,
  };

  const exists = (path: string) => path === '' || folders.has(path);
  const childrenOf = (path: string) =>
    [...folders, ...files.keys()]
      .filter((item) => parentOf(item) === path)
      .map((item) => item.slice(path ? path.length + 1 : 0))
      .sort();

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);

    const url = new URL(request.url ?? '/', 'http://fake');
    const method = request.method ?? 'GET';
    const rawPath = url.searchParams.get('path') ?? '';
    const path = rawPath.startsWith(DISK_PREFIX) ? rawPath.slice(DISK_PREFIX.length) : rawPath;

    // ссылка на загрузку токена не требует — как у настоящего Диска
    if (method === 'PUT' && url.pathname === '/upload-target') {
      files.set(path, Buffer.concat(chunks));
      return send(response, 201);
    }

    if (request.headers.authorization !== `OAuth ${state.token}`)
      return sendError(response, 401, 'UnauthorizedError', 'Не авторизован.');

    if (method === 'PUT' && url.pathname === '/v1/disk/resources') {
      if (!exists(parentOf(path)))
        return sendError(
          response,
          409,
          'DiskPathDoesntExistsError',
          'Указанного пути не существует.',
        );
      if (folders.has(path))
        return sendError(
          response,
          409,
          'DiskPathPointsToExistentDirectoryError',
          'По указанному пути уже существует папка с таким именем.',
        );

      folders.add(path);
      return send(response, 201, { href: `${DISK_PREFIX}${path}`, method: 'GET' });
    }

    if (method === 'GET' && url.pathname === '/v1/disk/resources') {
      if (!folders.has(path))
        return sendError(
          response,
          404,
          'DiskNotFoundError',
          'Не удалось найти запрошенный ресурс.',
        );

      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 20), pageSize);
      const names = childrenOf(path);

      return send(response, 200, {
        _embedded: {
          items: names.slice(offset, offset + limit).map((name) => ({ name })),
          total: names.length,
          offset,
          limit,
        },
      });
    }

    if (method === 'GET' && url.pathname === '/v1/disk/resources/upload') {
      const failure = state.failUpload(path);
      if (failure !== null) return sendError(response, failure, 'FakeError', `Ошибка ${failure}`);
      if (!folders.has(parentOf(path)))
        return sendError(
          response,
          409,
          'DiskPathDoesntExistsError',
          'Указанного пути не существует.',
        );
      if (files.has(path) || folders.has(path))
        return sendError(response, 409, 'DiskResourceAlreadyExistsError', 'Ресурс уже существует.');

      return send(response, 200, {
        href: `http://127.0.0.1:${(server.address() as AddressInfo).port}/upload-target?path=${encodeURIComponent(path)}`,
        method: 'PUT',
        templated: false,
      });
    }

    sendError(response, 404, 'NotFoundError', 'not found');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;

  return {
    url,
    files,
    folders,
    state,
    env: { YANDEX_DISK_TOKEN: FAKE_DISK_TOKEN, YANDEX_DISK_BASE_URL: url },
    close: () =>
      new Promise<void>((resolve) => {
        // fetch держит соединения открытыми — без этого close ждал бы их таймаута
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};

export type FakeYandexDiskType = Awaited<ReturnType<typeof startFakeYandexDisk>>;
