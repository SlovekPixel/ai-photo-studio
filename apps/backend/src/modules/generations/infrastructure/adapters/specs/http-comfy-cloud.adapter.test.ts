import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryIntegrationSecrets } from '~/core/secrets/specs/in-memory-integration-secrets';
import { HttpComfyCloudAdapter } from '~/modules/generations/infrastructure/adapters/http-comfy-cloud.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const BASE_URL = 'https://cloud.test';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Ответы по «МЕТОД путь»; всё остальное — 404. */
const routeFetch = (routes: Record<string, (request: Request) => Response | Promise<Response>>) =>
  vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    const handler = routes[`${request.method} ${pathname}`];

    return handler ? handler(request) : json(404, { message: 'not found' });
  });

const createAdapter = (apiKey = 'cloud-key') =>
  new HttpComfyCloudAdapter(
    createConfigStub({ COMFYUI_CLOUD_BASE_URL: `${BASE_URL}/` }),
    new InMemoryIntegrationSecrets({ comfyui: apiKey }),
  );

const WORKFLOW = { '6': { inputs: { prompt: 'p' }, class_type: 'OpenAIGPTImageNodeV2' } };

describe('HttpComfyCloudAdapter', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('Должен отправлять ключ в X-API-Key и в extra_data для платных узлов', async () => {
    const fetchMock = routeFetch({
      'POST /api/prompt': async (request) => {
        expect(request.headers.get('X-API-Key')).toBe('cloud-key');
        expect(request.redirect).toBe('error');
        expect(await request.json()).toEqual({
          prompt: WORKFLOW,
          extra_data: { api_key_comfy_org: 'cloud-key' },
        });

        return json(200, { prompt_id: 'p-1' });
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(createAdapter().submit(WORKFLOW)).resolves.toBe('p-1');
  });

  it('Должен загружать одноимённые фото в разные файлы Comfy Cloud', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch({
        'POST /api/upload/image': async (request) => {
          const form = await request.formData();
          const image = form.get('image');
          expect(image).toBeInstanceOf(File);
          expect(form.get('overwrite')).toBe('false');
          return json(200, { name: (image as File).name });
        },
      }),
    );
    const adapter = createAdapter();
    const image = { fileName: 'IMG_01.png', mimeType: 'image/png' as const };

    const names = await Promise.all([
      adapter.uploadImage({ ...image, data: Buffer.from('first image') }),
      adapter.uploadImage({ ...image, data: Buffer.from('second image') }),
    ]);
    expect(new Set(names).size).toBe(2);
    expect(names).toEqual([expect.stringMatching(/\.png$/), expect.stringMatching(/\.png$/)]);
  });

  it.each([
    [401, 'api-key-invalid', 'API-ключ Comfy неверный или отозван'],
    [402, 'insufficient-credits', 'На аккаунте Comfy закончились кредиты'],
    [429, 'subscription-inactive', 'Подписка Comfy Cloud неактивна'],
  ])('Должен переводить HTTP %i в понятную причину', async (status, code, message) => {
    vi.stubGlobal(
      'fetch',
      routeFetch({ 'POST /api/prompt': () => json(status, { message: 'nope' }) }),
    );

    await expect(createAdapter().submit(WORKFLOW)).rejects.toMatchObject({
      code,
      message,
      details: expect.stringContaining(`HTTP ${status} — nope`),
    });
  });

  it('Должен объяснять, почему workflow не принят', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch({
        'POST /api/prompt': () =>
          json(400, {
            error: { message: 'Prompt outputs failed validation' },
            node_errors: {
              '6': {
                class_type: 'OpenAIGPTImageNodeV2',
                errors: [{ message: 'Value not in list', details: 'model' }],
              },
            },
          }),
      }),
    );

    await expect(createAdapter().submit(WORKFLOW)).rejects.toMatchObject({
      code: 'workflow-rejected',
      details:
        'Prompt outputs failed validation\nУзел 6 (OpenAIGPTImageNodeV2): Value not in list — model',
    });
  });

  it('Должен различать очередь, выполнение и результат', async () => {
    const statuses = ['queued_waiting', 'executing', 'success'];
    vi.stubGlobal(
      'fetch',
      routeFetch({
        'GET /api/job/p-1/status': () => json(200, { status: statuses.shift() }),
        'GET /api/jobs/p-1': () =>
          json(200, {
            outputs: { '11': { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] } },
            preview_output: null,
          }),
      }),
    );
    const adapter = createAdapter();

    await expect(adapter.getState('p-1')).resolves.toEqual({ phase: 'queued' });
    await expect(adapter.getState('p-1')).resolves.toEqual({ phase: 'running' });
    await expect(adapter.getState('p-1')).resolves.toEqual({
      phase: 'done',
      result: {
        outputs: { '11': { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] } },
        preview: null,
      },
    });
  });

  it('Должен находить причину сбоя задачи — например, нехватку кредитов', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch({
        'GET /api/job/p-1/status': () => json(200, { status: 'error' }),
        'GET /api/jobs/p-1': () =>
          json(200, {
            execution_error: {
              node_id: '6',
              node_type: 'OpenAIGPTImageNodeV2',
              exception_type: 'InsufficientFundsError',
              exception_message: 'Not enough credits',
            },
          }),
      }),
    );

    await expect(createAdapter().getState('p-1')).resolves.toMatchObject({
      phase: 'failed',
      error: {
        code: 'insufficient-credits',
        details: expect.stringContaining(
          'Узел 6 (OpenAIGPTImageNodeV2)\nInsufficientFundsError: Not enough credits',
        ),
      },
    });
  });

  it('Должен скачивать результат по подписанной ссылке без ключа', async () => {
    const fetchMock = routeFetch({
      'GET /api/view': (request) => {
        expect(request.headers.get('X-API-Key')).toBe('cloud-key');
        expect(new URL(request.url).searchParams.get('filename')).toBe('out.png');

        return new Response(null, {
          status: 302,
          headers: { Location: 'https://storage.test/signed/out.png?sig=1' },
        });
      },
      'GET /signed/out.png': (request) => {
        // ключ не должен уйти на чужой хост
        expect(request.headers.get('X-API-Key')).toBeNull();

        return new Response(Buffer.from('png-bytes'));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const data = await createAdapter().download({
      filename: 'out.png',
      subfolder: '',
      type: 'output',
    });

    expect(data.toString()).toBe('png-bytes');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('Должен называть недоступность Cloud, если до сервера не достучаться', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed', {
          cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }),
        });
      }),
    );

    await expect(createAdapter().submit(WORKFLOW)).rejects.toMatchObject({
      code: 'cloud-unavailable',
      isFatal: true,
      details: expect.stringContaining('Comfy Cloud: ENOTFOUND'),
    });
  });

  it('Должен без ключа не ходить в Cloud, а называть причину', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(createAdapter('').submit(WORKFLOW)).rejects.toMatchObject({
      code: 'api-key-missing',
      message: 'Не задан ключ ComfyUI',
      isFatal: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Должен проверять переданный ключ, а не сохранённый', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch({
        'GET /api/queue': (request) =>
          request.headers.get('X-API-Key') === 'new-key'
            ? json(200, { queue_running: [] })
            : json(401, { message: 'Invalid API key' }),
      }),
    );

    await expect(createAdapter('old-key').verifyKey('new-key')).resolves.toBeUndefined();
    await expect(createAdapter('new-key').verifyKey('old-key')).rejects.toMatchObject({
      code: 'api-key-invalid',
    });
  });

  describe('checkConnection', () => {
    it('Должен сообщать, что ключ не задан, и не ходить в сеть', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      await expect(createAdapter('').checkConnection()).resolves.toEqual({
        ok: false,
        message: 'Comfy Cloud: не задан ключ ComfyUI',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('Должен проверять ключ чтением очереди', async () => {
      vi.stubGlobal(
        'fetch',
        routeFetch({ 'GET /api/queue': () => json(200, { queue_running: [] }) }),
      );
      await expect(createAdapter().checkConnection()).resolves.toEqual({
        ok: true,
        message: 'Comfy Cloud доступен, ключ принят',
      });

      vi.stubGlobal(
        'fetch',
        routeFetch({ 'GET /api/queue': () => json(401, { message: 'Invalid' }) }),
      );
      await expect(createAdapter().checkConnection()).resolves.toEqual({
        ok: false,
        message: 'API-ключ Comfy неверный или отозван',
      });
    });
  });
});
