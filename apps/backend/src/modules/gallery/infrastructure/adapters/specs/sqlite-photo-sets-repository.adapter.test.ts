import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { PhotoSetsLimitsType } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type {
  NewPhotoSetType,
  NewPhotoType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import { SqlitePhotoSetsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-photo-sets-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const LIMITS: PhotoSetsLimitsType = { maxTotalBytes: 1000, maxPhotosPerSet: 3 };

const newSet = (name: string): NewPhotoSetType => ({
  name,
  ownerId: 'maria-id',
  ownerLogin: 'maria',
  storagePrefix: `upload/${name}`,
});

const newPhoto = (name: string, size = 100): NewPhotoType => ({
  name,
  size,
  mimeType: 'image/jpeg',
  storageKey: `upload/Осень/${name}`,
});

describe('SqlitePhotoSetsRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let repository: SqlitePhotoSetsRepositoryAdapter;

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    repository = new SqlitePhotoSetsRepositoryAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  const createSet = async (name = 'Осень') =>
    (await repository.create(newSet(name))) as PhotoSetRecordType;

  it('Должен создавать пустой набор и считать название уникальным без учёта регистра, и для кириллицы', async () => {
    const set = await createSet('Осень');

    expect(set).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      ...newSet('Осень'),
      createdAt: expect.any(Date),
      photosCount: 0,
      totalBytes: 0,
      runsCount: 0,
    });
    await expect(repository.create(newSet('ОСЕНЬ'))).resolves.toBe('name-taken');
    await expect(repository.findById(set.id)).resolves.toEqual(set);
  });

  it('Должен переименовывать набор, не трогая его папку, и не отдавать занятое название', async () => {
    const autumn = await createSet('Осень');
    await createSet('Весна');

    await expect(repository.rename(autumn.id, 'Зима')).resolves.toEqual({
      ...autumn,
      name: 'Зима',
    });
    await expect(repository.rename(autumn.id, 'ВЕСНА')).resolves.toBe('name-taken');
    // своё же название в другом регистре — не занято
    await expect(repository.rename(autumn.id, 'ЗИМА')).resolves.toMatchObject({ name: 'ЗИМА' });
    await expect(repository.rename('0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11', 'Лето')).resolves.toBe(
      'set-not-found',
    );
    expect((await repository.findAll()).map(({ name }) => name)).toEqual(['Весна', 'ЗИМА']);
  });

  it('Должен освобождать старое название, но не папку переименованного набора', async () => {
    const autumn = await createSet('Осень');
    await repository.rename(autumn.id, 'Зима');

    // название свободно, а папка upload/Осень всё ещё у переименованного набора — без учёта регистра
    await expect(repository.create(newSet('ОСЕНЬ'))).resolves.toBe('prefix-taken');
    await expect(
      repository.create({ ...newSet('Осень'), storagePrefix: 'upload/Осень_2' }),
    ).resolves.toMatchObject({ name: 'Осень', storagePrefix: 'upload/Осень_2' });
    await expect(repository.findById(autumn.id)).resolves.toMatchObject({
      name: 'Зима',
      storagePrefix: 'upload/Осень',
    });
  });

  it('Должен отдавать наборы по названию с числом фото и объёмом', async () => {
    const autumn = await createSet('осень');
    await createSet('Весна');
    await repository.addPhotos(autumn.id, [newPhoto('a.jpg', 10), newPhoto('b.jpg', 20)], LIMITS);

    const sets = await repository.findAll();

    expect(
      sets.map(({ name, photosCount, totalBytes }) => ({ name, photosCount, totalBytes })),
    ).toEqual([
      { name: 'Весна', photosCount: 0, totalBytes: 0 },
      { name: 'осень', photosCount: 2, totalBytes: 30 },
    ]);
    await expect(repository.getUsedBytes()).resolves.toBe(30);
  });

  it('Должен добавлять фото, пропуская имена, которые уже есть в наборе', async () => {
    const set = await createSet();
    await repository.addPhotos(set.id, [newPhoto('IMG_1.jpg')], LIMITS);

    const result = await repository.addPhotos(
      set.id,
      [newPhoto('img_1.JPG'), newPhoto('IMG_2.jpg')],
      LIMITS,
    );

    expect(result).toEqual({
      status: 'added',
      duplicates: [newPhoto('img_1.JPG')],
      photos: [
        {
          id: expect.any(String),
          setId: set.id,
          ...newPhoto('IMG_2.jpg'),
          createdAt: expect.any(Date),
        },
      ],
    });
    // по кодам символов: заглавные раньше строчных, латиница раньше кириллицы
    await repository.addPhotos(set.id, [newPhoto('а.jpg')], LIMITS);
    expect((await repository.findPhotos(set.id)).map(({ name }) => name)).toEqual([
      'IMG_1.jpg',
      'IMG_2.jpg',
      'а.jpg',
    ]);
  });

  it('Должен не добавлять ничего, если часть не влезает в лимит набора или хранилища', async () => {
    const set = await createSet();
    const other = await createSet('Весна');
    await repository.addPhotos(other.id, [newPhoto('big.jpg', 900)], LIMITS);

    await expect(
      repository.addPhotos(set.id, [newPhoto('a.jpg', 50), newPhoto('b.jpg', 51)], LIMITS),
    ).resolves.toEqual({ status: 'storage-full' });
    await expect(
      repository.addPhotos(
        set.id,
        ['1', '2', '3', '4'].map((name) => newPhoto(`${name}.jpg`, 1)),
        LIMITS,
      ),
    ).resolves.toEqual({ status: 'set-full' });
    await expect(repository.findPhotos(set.id)).resolves.toEqual([]);
  });

  it('Должен отвечать set-not-found, если набора нет', async () => {
    await expect(
      repository.addPhotos('0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11', [newPhoto('a.jpg')], LIMITS),
    ).resolves.toEqual({ status: 'set-not-found' });
  });

  it('Должен удалять набор вместе с описью фото', async () => {
    const set = await createSet();
    const result = await repository.addPhotos(set.id, [newPhoto('a.jpg')], LIMITS);
    const [photo] = result.status === 'added' ? result.photos : [];

    await expect(repository.findPhoto(set.id, photo!.id)).resolves.toMatchObject({ name: 'a.jpg' });
    await expect(repository.delete(set.id)).resolves.toBe(true);
    await expect(repository.delete(set.id)).resolves.toBe(false);
    await expect(repository.findPhoto(set.id, photo!.id)).resolves.toBeNull();
    await expect(repository.getUsedBytes()).resolves.toBe(0);
  });

  it('Должен удалять отдельные фото', async () => {
    const set = await createSet();
    const result = await repository.addPhotos(
      set.id,
      [newPhoto('a.jpg'), newPhoto('b.jpg')],
      LIMITS,
    );
    const photos = result.status === 'added' ? result.photos : [];

    await repository.deletePhotos([photos[0]!.id]);

    expect((await repository.findPhotos(set.id)).map(({ name }) => name)).toEqual(['b.jpg']);
  });
});
