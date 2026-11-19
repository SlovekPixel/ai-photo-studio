import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryIntegrationSecrets } from '~/core/secrets/specs/in-memory-integration-secrets';
import { HttpYandexDiskAdapter } from '~/modules/yandex-disk/infrastructure/adapters/http-yandex-disk.adapter';
import {
  FAKE_DISK_TOKEN,
  type FakeYandexDiskType,
  startFakeYandexDisk,
} from '~/modules/yandex-disk/specs/fake-yandex-disk-server';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

describe('HttpYandexDiskAdapter', () => {
  let fake: FakeYandexDiskType;

  const createAdapter = (token = FAKE_DISK_TOKEN) =>
    new HttpYandexDiskAdapter(
      createConfigStub({ YANDEX_DISK_BASE_URL: `${fake.url}/` }),
      new InMemoryIntegrationSecrets({ 'yandex-disk': token }),
    );

  beforeAll(async () => {
    // страница содержимого папки — по 2 имени: проверяется продолжение по offset
    fake = await startFakeYandexDisk({ pageSize: 2 });
  });

  beforeEach(() => {
    fake.files.clear();
    fake.folders.clear();
    fake.state.token = FAKE_DISK_TOKEN;
    fake.state.failUpload = () => null;
  });

  afterAll(async () => {
    await fake.close();
  });

  it('Должен считать Диск подключённым, только когда задан токен', async () => {
    await expect(createAdapter().isConfigured()).resolves.toBe(true);
    await expect(createAdapter('').isConfigured()).resolves.toBe(false);
  });

  it('Должен проверять переданный токен записью и чтением папки ai_photo_studio', async () => {
    // сохранённого токена ещё нет — проверяется тот, что собираются сохранить
    await expect(createAdapter('').verifyToken(FAKE_DISK_TOKEN)).resolves.toBeUndefined();
    expect(fake.folders.has('ai_photo_studio')).toBe(true);

    await expect(createAdapter().verifyToken('foreign-token')).rejects.toMatchObject({
      code: 'token-invalid',
      message: 'Яндекс Диск не принял токен',
    });
  });

  it('Должен создавать папку и спокойно принимать уже существующую', async () => {
    const disk = createAdapter();

    await disk.createFolder('ai_photo_studio');
    await disk.createFolder('ai_photo_studio/Обложки');
    await disk.createFolder('ai_photo_studio/Обложки');

    expect([...fake.folders]).toEqual(['ai_photo_studio', 'ai_photo_studio/Обложки']);
  });

  it('Должен класть файл, не перезаписывая занятое имя', async () => {
    const disk = createAdapter();
    await disk.createFolder('ai_photo_studio');

    await expect(disk.upload('ai_photo_studio/a.png', Buffer.from('first'))).resolves.toBe(
      'uploaded',
    );
    await expect(disk.upload('ai_photo_studio/a.png', Buffer.from('second'))).resolves.toBe(
      'exists',
    );
    expect(fake.files.get('ai_photo_studio/a.png')?.toString()).toBe('first');
  });

  it('Должен читать содержимое папки всеми страницами и отвечать null, если папки нет', async () => {
    const disk = createAdapter();
    await disk.createFolder('ai_photo_studio');
    await disk.createFolder('ai_photo_studio/Обложки');
    for (const name of ['a.png', 'b.png', 'c.png'])
      await disk.upload(`ai_photo_studio/${name}`, Buffer.from(name));

    await expect(disk.listNames('ai_photo_studio')).resolves.toEqual([
      'a.png',
      'b.png',
      'c.png',
      'Обложки',
    ]);
    await expect(disk.listNames('ai_photo_studio/Нет такой')).resolves.toBeNull();
  });

  it('Должен без токена не ходить на Диск, а объяснять, что делать', async () => {
    await expect(createAdapter('').createFolder('ai_photo_studio')).rejects.toMatchObject({
      code: 'token-missing',
      message: 'Яндекс Диск не подключён',
      details: expect.stringContaining('«Настройках»'),
    });
  });

  it('Должен переводить отказ в токене в понятную причину', async () => {
    fake.state.token = 'другой';

    const error = await createAdapter()
      .createFolder('ai_photo_studio')
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      code: 'token-invalid',
      message: 'Яндекс Диск не принял токен',
      isFatal: true,
      details: expect.stringContaining('HTTP 401 — Не авторизован.'),
    });
  });

  it.each([
    [507, 'storage-full', 'На Яндекс Диске закончилось место', true, false],
    [429, 'rate-limited', 'Яндекс Диск просит подождать', false, true],
    [503, 'unavailable', 'Яндекс Диск недоступен', true, true],
    [400, 'request-failed', 'Яндекс Диск ответил ошибкой', false, true],
  ] as const)(
    'Должен переводить HTTP %i при загрузке в причину %s',
    async (status, code, message, isFatal, isRetryable) => {
      const disk = createAdapter();
      await disk.createFolder('ai_photo_studio');
      fake.state.failUpload = () => status;

      await expect(disk.upload('ai_photo_studio/a.png', Buffer.from('a'))).rejects.toMatchObject({
        code,
        message,
        isFatal,
        isRetryable,
      });
    },
  );

  it('Должен называть недоступным Диск, к которому не подключиться', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed', {
          cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }),
        });
      }),
    );

    try {
      await expect(createAdapter().createFolder('ai_photo_studio')).rejects.toMatchObject({
        code: 'unavailable',
        isFatal: true,
        details: expect.stringContaining('Яндекс Диск: ENOTFOUND'),
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
