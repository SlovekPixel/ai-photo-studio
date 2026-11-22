import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Результат Cloud — с сигнатурой PNG: галерея принимает только изображения. */
export const RESULT_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('generated-image'),
]);

/** Узлы сохранения всех шаблонов: GPT, SeedVR2, ветки NBP. */
const SAVE_NODES = ['11', '4', '91', '24', '28', '31', '34', '790', '791', '793', '795'];

interface ReceivedRequestType {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

/**
 * Comfy Cloud на локальном порту — ровно те ответы, что разбирает адаптер.
 * hold = true держит все задачи «в работе», пока его не снимут. validKey — какой ключ Cloud принимает
 * (с другим — 401); null — любой.
 */
export const startFakeComfy = async () => {
  const state = {
    hold: false,
    validKey: null as string | null,
    requests: [] as ReceivedRequestType[],
  };
  let promptNumber = 0;

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);

    const { pathname } = new URL(request.url ?? '/', 'http://fake');
    const method = request.method ?? 'GET';
    state.requests.push({
      method,
      path: pathname,
      headers: request.headers,
      body: Buffer.concat(chunks),
    });

    const send = (status: number, body: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    if (state.validKey !== null && request.headers['x-api-key'] !== state.validKey)
      return send(401, { message: 'Invalid API key' });

    if (method === 'GET' && pathname === '/api/queue')
      return send(200, { queue_running: [], queue_pending: [] });
    if (method === 'POST' && pathname === '/api/upload/image')
      return send(200, { name: `cloud-${state.requests.length}.png` });
    if (method === 'POST' && pathname === '/api/prompt')
      return send(200, { prompt_id: `cloud-${++promptNumber}` });
    if (method === 'GET' && /^\/api\/job\/[^/]+\/status$/.test(pathname))
      return send(200, { status: state.hold ? 'executing' : 'success' });
    if (method === 'GET' && pathname.startsWith('/api/jobs/'))
      return send(200, {
        outputs: Object.fromEntries(
          SAVE_NODES.map((node) => [
            node,
            { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] },
          ]),
        ),
      });
    if (method === 'GET' && pathname === '/api/view') {
      response.writeHead(302, { Location: '/storage/out.png?signature=1' });
      return response.end();
    }
    if (method === 'GET' && pathname === '/storage/out.png') {
      response.writeHead(200, { 'Content-Type': 'image/png' });
      return response.end(RESULT_BYTES);
    }

    send(404, { message: 'not found' });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    state,
    received: (method: string, path: string) =>
      state.requests.filter((request) => request.method === method && request.path === path),
    close: () =>
      new Promise<void>((resolve) => {
        // fetch держит соединения открытыми — без этого close ждал бы их таймаута
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};
