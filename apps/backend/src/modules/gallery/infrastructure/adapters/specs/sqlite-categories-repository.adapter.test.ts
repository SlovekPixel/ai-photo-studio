import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { CategoryRecordType } from '~/modules/gallery/domain/types/photo-set.type';
import { SqliteCategoriesRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-categories-repository.adapter';
import { SqlitePhotoSetsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-photo-sets-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

describe('SqliteCategoriesRepositoryAdapter', () => {
  let database: SqliteDatabase;
  let categories: SqliteCategoriesRepositoryAdapter;
  let photoSets: SqlitePhotoSetsRepositoryAdapter;

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    categories = new SqliteCategoriesRepositoryAdapter(database);
    photoSets = new SqlitePhotoSetsRepositoryAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен отдавать заведённые миграцией подкатегории по названию', async () => {
    expect((await categories.findAll()).map(({ name, setsCount }) => [name, setsCount])).toEqual([
      ['Водолазки', 0],
      ['Джинсы', 0],
      ['Поло', 0],
    ]);
  });

  it('Должен создавать и переименовывать, не повторяя названия без учёта регистра', async () => {
    const shorts = (await categories.create('Шорты')) as CategoryRecordType;

    expect(shorts).toEqual({
      id: expect.any(String),
      name: 'Шорты',
      createdAt: expect.any(Date),
      setsCount: 0,
    });
    await expect(categories.create('ШОРТЫ')).resolves.toBe('name-taken');
    await expect(categories.rename(shorts.id, 'поло')).resolves.toBe('name-taken');
    // своё же название в другом регистре — можно
    await expect(categories.rename(shorts.id, 'ШОРТЫ')).resolves.toMatchObject({ name: 'ШОРТЫ' });
    await expect(categories.rename('0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11', 'Юбки')).resolves.toBe(
      'not-found',
    );
  });

  it('Должен удалять только пустую подкатегорию и считать её наборы в обоих разделах', async () => {
    const shorts = (await categories.create('Шорты')) as CategoryRecordType;
    const set = { categoryId: shorts.id, ownerId: 'admin', ownerLogin: 'admin' };
    await photoSets.create({
      ...set,
      section: 'product',
      wbFolder: null,
      name: 'PK-1',
      storagePrefix: 'a',
    });
    await photoSets.create({
      ...set,
      section: 'wb',
      wbFolder: 'funnels',
      name: 'Лето',
      storagePrefix: 'b',
    });

    await expect(categories.findById(shorts.id)).resolves.toMatchObject({ setsCount: 2 });
    await expect(categories.delete(shorts.id)).resolves.toBe('not-empty');

    const empty = (await categories.create('Юбки')) as CategoryRecordType;
    await expect(categories.delete(empty.id)).resolves.toBe('deleted');
    await expect(categories.delete(empty.id)).resolves.toBe('not-found');
  });
});
