import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';
import type { NewResultRunType } from '~/modules/gallery/domain/types/result-run.type';
import { SqlitePhotoSetsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-photo-sets-repository.adapter';
import { SqliteResultRunsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-result-runs-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const RUN_ID = '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11';
const LIMIT = 1000;

describe('SqliteResultRunsRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let photoSets: SqlitePhotoSetsRepositoryAdapter;
  let runs: SqliteResultRunsRepositoryAdapter;
  let setId: string;

  const newRun = (overrides: Partial<NewResultRunType> = {}): NewResultRunType => ({
    id: RUN_ID,
    name: 'Тест',
    setId,
    folder: 'gpt-covers_2026-11-01_14-05-07',
    storagePrefix: 'upload/Осень/results/gpt-covers_2026-11-01_14-05-07',
    workflow: 'gpt-covers',
    ownerId: 'maria-id',
    ownerLogin: 'maria',
    createdAt: new Date(),
    ...overrides,
  });

  const file = (name: string, size = 100) => ({
    name,
    size,
    mimeType: 'image/png' as const,
    storageKey: `upload/Осень/results/run/${name}`,
  });

  beforeEach(async () => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    photoSets = new SqlitePhotoSetsRepositoryAdapter(database);
    runs = new SqliteResultRunsRepositoryAdapter(database);
    setId = (
      (await photoSets.create({
        section: 'product',
        categoryId: '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6',
        wbFolder: null,
        name: 'Осень',
        ownerId: 'maria-id',
        ownerLogin: 'maria',
        storagePrefix: 'upload/Осень',
      })) as PhotoSetRecordType
    ).id;
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен заводить папку генерации, а с тем же именем в наборе — нет', async () => {
    await expect(runs.create(newRun())).resolves.toMatchObject({
      id: RUN_ID,
      folder: 'gpt-covers_2026-11-01_14-05-07',
      filesCount: 0,
      totalBytes: 0,
    });
    await expect(runs.create(newRun({ id: '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c12' }))).resolves.toBe(
      'folder-taken',
    );
    await expect(
      runs.create(newRun({ setId: '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c13' })),
    ).resolves.toBe('set-not-found');
    // в галерее считаются только папки с результатами
    await expect(photoSets.findById(setId)).resolves.toMatchObject({ runsCount: 0 });
    await runs.addFile(RUN_ID, file('a.png'), LIMIT);
    await expect(photoSets.findById(setId)).resolves.toMatchObject({ runsCount: 1 });
  });

  it('Должен записывать результаты, считая место вместе с фото наборов', async () => {
    await runs.create(newRun());
    await photoSets.addPhotos(
      setId,
      [{ ...file('photo.png', 800), storageKey: 'upload/Осень/photo.png' }],
      {
        maxTotalBytes: LIMIT,
        maxPhotosPerSet: 10,
      },
    );

    await expect(runs.addFile(RUN_ID, file('a.png', 150), LIMIT)).resolves.toMatchObject({
      name: 'a.png',
    });
    await expect(runs.addFile(RUN_ID, file('A.PNG'), LIMIT)).resolves.toBe('name-taken');
    await expect(runs.addFile(RUN_ID, file('b.png', 100), LIMIT)).resolves.toBe('storage-full');
    await expect(
      runs.addFile('0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c12', file('c.png'), LIMIT),
    ).resolves.toBe('run-not-found');

    await expect(photoSets.getUsedBytes()).resolves.toBe(950);
    await expect(runs.findById(RUN_ID)).resolves.toMatchObject({ filesCount: 1, totalBytes: 150 });
  });

  it('Должен убирать только пустую папку генерации', async () => {
    await runs.create(newRun());
    await expect(runs.deleteIfEmpty(RUN_ID)).resolves.toBe(true);

    await runs.create(newRun());
    await runs.addFile(RUN_ID, file('a.png'), LIMIT);
    await expect(runs.deleteIfEmpty(RUN_ID)).resolves.toBe(false);
  });

  it('Должен записывать изображения формы в опись папки — в лимит места, но не в результаты', async () => {
    await runs.create(newRun());
    const inputs = [
      { ...file('base.png', 300), storageKey: 'generations/job/input_1.png' },
      // имя как у результата — у изображений формы своё пространство имён
      { ...file('a.png', 200), storageKey: 'generations/job/input_2.png' },
    ];

    await expect(runs.addInputs(RUN_ID, inputs, LIMIT)).resolves.toBe('added');
    await expect(runs.addFile(RUN_ID, file('a.png', 100), LIMIT)).resolves.toMatchObject({
      name: 'a.png',
    });

    await expect(photoSets.getUsedBytes()).resolves.toBe(600);
    await expect(runs.findById(RUN_ID)).resolves.toMatchObject({ filesCount: 1, totalBytes: 100 });
    await expect(runs.findFiles(RUN_ID)).resolves.toMatchObject([{ name: 'a.png' }]);
    await expect(runs.findInputKeys(RUN_ID)).resolves.toEqual([
      'generations/job/input_1.png',
      'generations/job/input_2.png',
    ]);
    await expect(runs.findInputKeysBySet(setId)).resolves.toHaveLength(2);
    // лимит проверяется на все изображения разом
    await expect(
      runs.addInputs(RUN_ID, [{ ...file('big.png', 401), storageKey: 'generations/job/x' }], LIMIT),
    ).resolves.toBe('storage-full');
    await expect(
      runs.addInputs('0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c12', inputs, LIMIT),
    ).resolves.toBe('run-not-found');
  });

  it('Должен прятать от галереи папку, где одни изображения формы, и не считать её пустой', async () => {
    await runs.create(newRun());
    await runs.addInputs(
      RUN_ID,
      [{ ...file('base.png'), storageKey: 'generations/job/input.png' }],
      LIMIT,
    );

    await expect(runs.findBySet(setId)).resolves.toEqual([]);
    await expect(runs.deleteIfEmpty(RUN_ID)).resolves.toBe(false);
  });

  it('Должен удалять папку генерации с описью всех её файлов', async () => {
    await runs.create(newRun());
    await runs.addFile(RUN_ID, file('a.png'), LIMIT);
    await runs.addInputs(RUN_ID, [{ ...file('b.png'), storageKey: 'generations/job/b' }], LIMIT);

    await expect(runs.delete(RUN_ID)).resolves.toBe(true);
    await expect(runs.findById(RUN_ID)).resolves.toBeNull();
    await expect(photoSets.getUsedBytes()).resolves.toBe(0);
    await expect(runs.delete(RUN_ID)).resolves.toBe(false);
  });

  it('Должен удалять опись результатов вместе с набором', async () => {
    await runs.create(newRun());
    await runs.addFile(RUN_ID, file('m1/r1.png'), LIMIT);

    await photoSets.delete(setId);

    await expect(runs.findById(RUN_ID)).resolves.toBeNull();
    await expect(runs.findFiles(RUN_ID)).resolves.toEqual([]);
  });
});
