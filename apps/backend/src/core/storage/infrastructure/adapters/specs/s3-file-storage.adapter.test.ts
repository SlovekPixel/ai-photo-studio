import { text } from 'node:stream/consumers';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import { readS3Environment } from '~/core/storage/application/services/read-s3-environment';
import { S3FileStorageAdapter } from '~/core/storage/infrastructure/adapters/s3-file-storage.adapter';
import { type FakeS3Type, startFakeS3 } from '~/core/storage/specs/fake-s3-server';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

describe('S3FileStorageAdapter', () => {
  let fake: FakeS3Type;
  const adapters: S3FileStorageAdapter[] = [];

  // через порт: тест проверяет контракт, на который опирается галерея
  const createStorage = (overrides: Partial<ConfigSchemaType> = {}): IFileStoragePort => {
    const adapter = new S3FileStorageAdapter(
      readS3Environment(createConfigStub({ ...fake.env, ...overrides })),
    );
    adapters.push(adapter);

    return adapter;
  };

  beforeAll(async () => {
    // страница листинга из двух ключей: удаление «папки» должно пройти все страницы
    fake = await startFakeS3({ pageSize: 2 });
  });

  afterEach(() => {
    fake.objects.clear();
    fake.state.failPut = () => false;
    for (const adapter of adapters.splice(0)) adapter.onModuleDestroy();
  });

  afterAll(async () => {
    await fake.close();
  });

  it('Должен класть объект по ключу с типом и отдавать его потоком', async () => {
    const storage = createStorage();

    await storage.put('upload/Осень 2026/Фото 1.jpg', Buffer.from('фото'), 'image/jpeg');

    expect(fake.objects.get('upload/Осень 2026/Фото 1.jpg')).toEqual({
      body: Buffer.from('фото'),
      contentType: 'image/jpeg',
    });
    await expect(text((await storage.read('upload/Осень 2026/Фото 1.jpg'))!)).resolves.toBe('фото');
    await expect(storage.isConfigured()).resolves.toBe(true);
  });

  it('Должен копировать объект внутри хранилища вместе с типом, в том числе с кириллицей в пути', async () => {
    const storage = createStorage();
    await storage.put('upload/Осень 2026/Фото 1.jpg', Buffer.from('фото'), 'image/jpeg');

    await storage.copy('upload/Осень 2026/Фото 1.jpg', 'upload/Лучшее/Фото 1.jpg');

    expect(fake.objects.get('upload/Лучшее/Фото 1.jpg')).toEqual({
      body: Buffer.from('фото'),
      contentType: 'image/jpeg',
    });
    // источник на месте
    expect(fake.objects.has('upload/Осень 2026/Фото 1.jpg')).toBe(true);
    await expect(storage.copy('upload/нет/a.jpg', 'upload/Лучшее/a.jpg')).rejects.toMatchObject({
      message: 'Не удалось скопировать файл в хранилище',
    });
  });

  it('Должен отвечать null на чтение несуществующего объекта', async () => {
    await expect(createStorage().read('upload/нет/a.jpg')).resolves.toBeNull();
  });

  it('Должен удалять отдельные объекты и «папку» целиком, не задевая соседнюю с похожим именем', async () => {
    const storage = createStorage();
    for (const key of ['upload/a/1.jpg', 'upload/a/2.jpg', 'upload/a/3.jpg', 'upload/a/4.jpg'])
      await storage.put(key, Buffer.from(key), 'image/jpeg');
    await storage.put('upload/a b/1.jpg', Buffer.from('сосед'), 'image/jpeg');

    await storage.delete(['upload/a/1.jpg', 'upload/a/нет.jpg']);
    expect(fake.objects.has('upload/a/1.jpg')).toBe(false);

    await storage.deleteByPrefix('upload/a');
    expect([...fake.objects.keys()]).toEqual(['upload/a b/1.jpg']);
  });

  it.each(['', 'upload/', 'upload//a.jpg', 'upload/../a.jpg'])(
    'Должен не принимать ключ «%s»: пустой префикс стёр бы весь бакет',
    async (key) => {
      const storage = createStorage();

      await expect(storage.deleteByPrefix(key)).rejects.toMatchObject({
        message: 'Недопустимый путь в хранилище',
      });
      await expect(storage.put(key, Buffer.from('x'), 'image/jpeg')).rejects.toMatchObject({
        message: 'Недопустимый путь в хранилище',
      });
    },
  );

  it('Должен отвечать 503 «не настроено», пока не заданы бакет и ключи', async () => {
    const storage = createStorage({ STORAGE_S3_SECRET_ACCESS_KEY: '' });

    await expect(storage.isConfigured()).resolves.toBe(false);
    await expect(
      storage.put('upload/a/1.jpg', Buffer.from('x'), 'image/jpeg'),
    ).rejects.toMatchObject({ message: 'Хранилище S3 не настроено', status: 503 });
  });

  it('Должен называть причину: чужой ключ, нет бакета, S3 недоступен', async () => {
    await expect(
      createStorage({ STORAGE_S3_ACCESS_KEY_ID: 'wrong' }).put(
        'upload/a/1.jpg',
        Buffer.from('x'),
        'image/jpeg',
      ),
    ).rejects.toMatchObject({ message: 'S3 не принял ключи доступа', status: 502 });

    await expect(
      createStorage({ STORAGE_S3_BUCKET: 'other' }).read('upload/a/1.jpg'),
    ).rejects.toMatchObject({ message: 'Бакет S3 не найден', status: 502 });

    fake.state.failPut = () => true;
    await expect(
      createStorage().put('upload/a/1.jpg', Buffer.from('x'), 'image/jpeg'),
    ).rejects.toMatchObject({ message: 'Хранилище S3 недоступно', status: 503 });

    // порт, на котором никто не слушает
    await expect(
      createStorage({ STORAGE_S3_ENDPOINT: 'http://127.0.0.1:1' }).read('upload/a/1.jpg'),
    ).rejects.toMatchObject({ message: 'Хранилище S3 недоступно', status: 503 });
  });
});
