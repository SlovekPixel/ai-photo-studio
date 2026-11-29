import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { CREATIVE_FUNNEL_RESULTS_CATEGORY_ID, UPSCALE_UPLOAD_CATEGORY_ID } from 'constants/gallery';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type {
  DeleteCategoryResultType,
  ICategoriesRepositoryPort,
  SaveCategoryResultType,
} from '~/modules/gallery/application/ports/categories-repository.port';
import { toNameKey } from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type { CategoryRecordType } from '~/modules/gallery/domain/types/photo-set.type';

const categoryRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  created_at: z.number(),
  sets_count: z.number(),
});

const idRowSchema = z.object({ id: z.string() });

const toCategory = (row: unknown): CategoryRecordType => {
  const category = categoryRowSchema.parse(row);

  return {
    id: category.id,
    name: category.name,
    createdAt: new Date(category.created_at),
    setsCount: category.sets_count,
  };
};

const SELECT_CATEGORIES = `
  SELECT c.*, (SELECT count(*) FROM photo_sets s WHERE s.category_id = c.id) AS sets_count
  FROM gallery_categories c
  WHERE c.id NOT IN ('${UPSCALE_UPLOAD_CATEGORY_ID}', '${CREATIVE_FUNNEL_RESULTS_CATEGORY_ID}')
`;

/** Таблица gallery_categories: название уникально по ключу в нижнем регистре — COLLATE NOCASE не знает кириллицы. */
@Injectable()
export class SqliteCategoriesRepositoryAdapter implements ICategoriesRepositoryPort {
  private readonly selectAllStatement: StatementSync;
  private readonly selectByIdStatement: StatementSync;
  private readonly selectIdByNameStatement: StatementSync;
  private readonly insertStatement: StatementSync;
  private readonly renameStatement: StatementSync;
  private readonly deleteStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.selectAllStatement = database.prepare(`${SELECT_CATEGORIES} ORDER BY c.name_key`);
    this.selectByIdStatement = database.prepare(`${SELECT_CATEGORIES} AND c.id = :id`);
    this.selectIdByNameStatement = database.prepare(
      'SELECT id FROM gallery_categories WHERE name_key = :nameKey',
    );
    this.insertStatement = database.prepare(`
      INSERT INTO gallery_categories (id, name, name_key, created_at)
      VALUES (:id, :name, :nameKey, :createdAt)
    `);
    this.renameStatement = database.prepare(
      'UPDATE gallery_categories SET name = :name, name_key = :nameKey WHERE id = :id',
    );
    this.deleteStatement = database.prepare('DELETE FROM gallery_categories WHERE id = :id');
  }

  async findAll(): Promise<CategoryRecordType[]> {
    return this.selectAllStatement.all().map(toCategory);
  }

  async findById(id: string): Promise<CategoryRecordType | null> {
    const row = this.selectByIdStatement.get({ id });

    return row === undefined ? null : toCategory(row);
  }

  async create(name: string): Promise<CategoryRecordType | 'name-taken'> {
    return this.database.transaction(() => {
      const nameKey = toNameKey(name);
      if (this.selectIdByNameStatement.get({ nameKey }) !== undefined) return 'name-taken';

      const id = randomUUID();
      this.insertStatement.run({ id, name, nameKey, createdAt: Date.now() });

      return toCategory(this.selectByIdStatement.get({ id }));
    });
  }

  async rename(id: string, name: string): Promise<SaveCategoryResultType> {
    return this.database.transaction((): SaveCategoryResultType => {
      if (this.selectByIdStatement.get({ id }) === undefined) return 'not-found';

      const nameKey = toNameKey(name);
      const holder = this.selectIdByNameStatement.get({ nameKey });
      // своё же название в другом регистре — не занято
      if (holder !== undefined && idRowSchema.parse(holder).id !== id) return 'name-taken';

      this.renameStatement.run({ id, name, nameKey });

      return toCategory(this.selectByIdStatement.get({ id }));
    });
  }

  async delete(id: string): Promise<DeleteCategoryResultType> {
    return this.database.transaction((): DeleteCategoryResultType => {
      const row = this.selectByIdStatement.get({ id });
      if (row === undefined) return 'not-found';
      if (toCategory(row).setsCount > 0) return 'not-empty';

      this.deleteStatement.run({ id });

      return 'deleted';
    });
  }
}
