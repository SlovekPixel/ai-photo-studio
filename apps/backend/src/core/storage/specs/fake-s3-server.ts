import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const FAKE_S3_BUCKET = 'photos';
export const FAKE_S3_ACCESS_KEY_ID = 'fake-access-key';

interface StoredObjectType {
  body: Buffer;
  contentType: string;
}

interface FakeS3OptionsType {
  /** Сколько ключей в странице листинга: маленькая страница проверяет продолжение по токену. */
  pageSize?: number;
}

const XML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

const escapeXml = (value: string) => value.replace(/[&<>"']/g, (char) => XML_ENTITIES[char]!);

const sendXml = (response: ServerResponse, status: number, xml: string) => {
  response.writeHead(status, { 'Content-Type': 'application/xml' });
  response.end(`<?xml version="1.0" encoding="UTF-8"?>${xml}`);
};

const sendError = (response: ServerResponse, status: number, code: string) =>
  sendXml(response, status, `<Error><Code>${code}</Code><Message>${code}</Message></Error>`);

/**
 * S3 на локальном порту — path-style, как ходит адаптер: PutObject, CopyObject, GetObject, DeleteObject и
 * ListObjectsV2 с продолжением по токену. Подпись не проверяется, но чужой ключ доступа — 403.
 * failPut — ключи, запись которых отвечает 500.
 */
export const startFakeS3 = async ({ pageSize = 1000 }: FakeS3OptionsType = {}) => {
  const objects = new Map<string, StoredObjectType>();
  const state = { failPut: (_key: string) => false };

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);

    const url = new URL(request.url ?? '/', 'http://fake');
    const [bucket = '', ...segments] = url.pathname.slice(1).split('/').map(decodeURIComponent);
    const key = segments.join('/');
    const method = request.method ?? 'GET';

    if (!request.headers.authorization?.includes(`Credential=${FAKE_S3_ACCESS_KEY_ID}/`))
      return sendError(response, 403, 'InvalidAccessKeyId');
    if (bucket !== FAKE_S3_BUCKET) return sendError(response, 404, 'NoSuchBucket');

    if (method === 'PUT' && key) {
      if (state.failPut(key)) return sendError(response, 500, 'InternalError');

      const copySource = request.headers['x-amz-copy-source'];
      if (typeof copySource === 'string') {
        const [sourceBucket, ...sourceSegments] = decodeURIComponent(copySource)
          .replace(/^\//, '')
          .split('/');
        const source = sourceBucket === bucket ? objects.get(sourceSegments.join('/')) : undefined;
        if (!source) return sendError(response, 404, 'NoSuchKey');

        objects.set(key, { body: Buffer.from(source.body), contentType: source.contentType });
        return sendXml(
          response,
          200,
          '<CopyObjectResult><ETag>"fake"</ETag>' +
            `<LastModified>${new Date().toISOString()}</LastModified></CopyObjectResult>`,
        );
      }

      objects.set(key, {
        body: Buffer.concat(chunks),
        contentType: request.headers['content-type'] ?? 'application/octet-stream',
      });
      response.writeHead(200, { ETag: '"fake"' });
      return response.end();
    }

    if (method === 'GET' && key) {
      const object = objects.get(key);
      if (!object) return sendError(response, 404, 'NoSuchKey');

      response.writeHead(200, {
        'Content-Type': object.contentType,
        'Content-Length': object.body.length,
      });
      return response.end(object.body);
    }

    if (method === 'DELETE' && key) {
      objects.delete(key);
      response.writeHead(204);
      return response.end();
    }

    if (method === 'GET' && url.searchParams.get('list-type') === '2') {
      const prefix = url.searchParams.get('prefix') ?? '';
      // токен, как у S3, привязан к последнему отданному ключу, а не к номеру позиции
      const token = url.searchParams.get('continuation-token');
      const after = token ? Buffer.from(token, 'base64url').toString() : '';
      // S3 отдаёт ключи по порядку байтов UTF-8
      const matching = [...objects.keys()]
        .filter((name) => name.startsWith(prefix) && name > after)
        .sort();
      const page = matching.slice(0, pageSize);
      const truncated = pageSize < matching.length;
      const nextToken = Buffer.from(page.at(-1) ?? '').toString('base64url');

      return sendXml(
        response,
        200,
        '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">' +
          `<Name>${bucket}</Name><Prefix>${escapeXml(prefix)}</Prefix>` +
          `<KeyCount>${page.length}</KeyCount><MaxKeys>${pageSize}</MaxKeys>` +
          `<IsTruncated>${truncated}</IsTruncated>` +
          (truncated ? `<NextContinuationToken>${nextToken}</NextContinuationToken>` : '') +
          page
            .map(
              (name) =>
                `<Contents><Key>${escapeXml(name)}</Key><Size>${objects.get(name)!.body.length}</Size></Contents>`,
            )
            .join('') +
          '</ListBucketResult>',
      );
    }

    sendError(response, 400, 'NotImplemented');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;

  return {
    url,
    objects,
    state,
    /** STORAGE_S3_* для приложения, которое ходит в этот S3. */
    env: {
      STORAGE_S3_ENDPOINT: url,
      STORAGE_S3_REGION: 'ru-1',
      STORAGE_S3_BUCKET: FAKE_S3_BUCKET,
      STORAGE_S3_ACCESS_KEY_ID: FAKE_S3_ACCESS_KEY_ID,
      STORAGE_S3_SECRET_ACCESS_KEY: 'fake-secret-key',
    },
    close: () =>
      new Promise<void>((resolve) => {
        // SDK держит соединения открытыми — без этого close ждал бы их таймаута
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};

export type FakeS3Type = Awaited<ReturnType<typeof startFakeS3>>;
