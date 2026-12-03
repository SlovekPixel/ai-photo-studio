import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { CREATIVE_FUNNEL_RESULTS_SET_ID, GALLERY_SECTIONS, WB_FOLDERS } from 'constants/gallery';
import { IMAGE_MIME_TYPES } from 'constants/images';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { SELECT_USED_BYTES } from '~/core/database/infrastructure/used-bytes.query';
import type {
  AddPhotosResultType,
  CreatePhotoSetResultType,
  IPhotoSetsRepositoryPort,
  PhotoSetsLimitsType,
  RenamePhotoSetResultType,
} from '~/modules/gallery/application/ports/photo-sets-repository.port';
import {
  toNameKey,
  toPhotoSetLabel,
  toPhotoSetPath,
} from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type {
  NewPhotoSetType,
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import type { PickedGalleryPhotoSourceType } from '~/modules/gallery/domain/types/result-run.type';

const photoSetRowSchema = z.object({
  id: z.string(),
  is_upscale_upload: z.union([z.literal(0), z.literal(1)]),
  section: z.enum(GALLERY_SECTIONS),
  category_id: z.string(),
  category_name: z.string(),
  wb_folder: z.union([z.literal(''), z.enum(WB_FOLDERS)]),
  name: z.string(),
  owner_id: z.string(),
  owner_login: z.string(),
  storage_prefix: z.string(),
  created_at: z.number(),
  photos_count: z.number(),
  total_bytes: z.number(),
  runs_count: z.number(),
});

const photoRowSchema = z.object({
  id: z.string(),
  set_id: z.string(),
  name: z.string(),
  storage_key: z.string(),
  mime_type: z.enum(IMAGE_MIME_TYPES),
  size: z.number(),
  created_at: z.number(),
});

const photoSourceRowSchema = photoRowSchema
  .pick({ id: true, set_id: true, name: true, storage_key: true, mime_type: true })
  .extend(
    photoSetRowSchema.pick({
      section: true,
      wb_folder: true,
      category_name: true,
      is_upscale_upload: true,
    }).shape,
  )
  .extend({ set_name: z.string() });

const totalRowSchema = z.object({ total: z.number() });
const idRowSchema = z.object({ id: z.string() });

const toPhotoSet = (row: unknown): PhotoSetRecordType => {
  const set = photoSetRowSchema.parse(row);

  return {
    id: set.id,
    ...(set.is_upscale_upload ? { isUpscaleUpload: true } : {}),
    section: set.section,
    categoryId: set.category_id,
    categoryName: set.category_name,
    wbFolder: set.wb_folder || null,
    name: set.name,
    ownerId: set.owner_id,
    ownerLogin: set.owner_login,
    storagePrefix: set.storage_prefix,
    createdAt: new Date(set.created_at),
    photosCount: set.photos_count,
    totalBytes: set.total_bytes,
    runsCount: set.runs_count,
  };
};

const toPhoto = (row: unknown): PhotoRecordType => {
  const photo = photoRowSchema.parse(row);

  return {
    id: photo.id,
    setId: photo.set_id,
    name: photo.name,
    storageKey: photo.storage_key,
    mimeType: photo.mime_type,
    size: photo.size,
    createdAt: new Date(photo.created_at),
  };
};

const toPhotoSetOrNull = (row: unknown) => (row === undefined ? null : toPhotoSet(row));
const toPhotoOrNull = (row: unknown) => (row === undefined ? null : toPhoto(row));

// число фото и объём считаются по описи, отдельно их не храним — не разойдутся
const SELECT_SETS_WITH_TOTALS = `
  SELECT s.*, c.name AS category_name, count(p.id) AS photos_count,
    coalesce(sum(p.size), 0) AS total_bytes,
    (SELECT count(*) FROM result_runs r WHERE r.set_id = s.id
       AND r.workflow <> 'seedvr2-upscale'
       AND EXISTS (SELECT 1 FROM result_files f WHERE f.run_id = r.id AND f.kind = 'result')) AS runs_count
  FROM photo_sets s
  JOIN gallery_categories c ON c.id = s.category_id
  LEFT JOIN photos p ON p.set_id = s.id
`;

/**
 * Таблицы photo_sets и photos в SQLite. Фото удаляются вместе с набором (ON DELETE CASCADE).
 * Название набора уникально в его папке галереи, «папка» в хранилище — у всех; ключи — в нижнем регистре:
 * COLLATE NOCASE не знает кириллицы. Папка WB у фото товара — '' (NULL в UNIQUE не совпадают).
 */
@Injectable()
export class SqlitePhotoSetsRepositoryAdapter implements IPhotoSetsRepositoryPort {
  private readonly selectAllStatement: StatementSync;
  private readonly selectByIdStatement: StatementSync;
  private readonly selectIdByNameStatement: StatementSync;
  private readonly selectIdByPrefixStatement: StatementSync;
  private readonly selectCategoryStatement: StatementSync;
  private readonly insertSetStatement: StatementSync;
  private readonly renameSetStatement: StatementSync;
  private readonly deleteSetStatement: StatementSync;
  private readonly selectPhotosStatement: StatementSync;
  private readonly selectPhotoStatement: StatementSync;
  private readonly selectPhotoByIdStatement: StatementSync;
  private readonly selectPhotoSourcesByIdsStatement: StatementSync;
  private readonly selectPhotoByNameStatement: StatementSync;
  private readonly countSetPhotosStatement: StatementSync;
  private readonly sumSizesStatement: StatementSync;
  private readonly insertPhotoStatement: StatementSync;
  private readonly deletePhotoStatement: StatementSync;

  constructor(private readonly database: SqliteDatabase) {
    this.selectAllStatement = database.prepare(
      `${SELECT_SETS_WITH_TOTALS}
        WHERE s.is_upscale_upload = 0 AND s.id <> '${CREATIVE_FUNNEL_RESULTS_SET_ID}'
        GROUP BY s.id ORDER BY s.name_key`,
    );
    this.selectByIdStatement = database.prepare(
      `${SELECT_SETS_WITH_TOTALS} WHERE s.id = :id GROUP BY s.id`,
    );
    this.selectIdByNameStatement = database.prepare(`
      SELECT id FROM photo_sets
      WHERE section = :section AND category_id = :categoryId AND wb_folder = :wbFolder
        AND name_key = :nameKey
    `);
    this.selectIdByPrefixStatement = database.prepare(
      'SELECT id FROM photo_sets WHERE storage_prefix_key = :prefixKey',
    );
    this.selectCategoryStatement = database.prepare(
      'SELECT id FROM gallery_categories WHERE id = :categoryId',
    );
    // занятые название и папка проверяются в той же транзакции: решение принимает use-case
    this.insertSetStatement = database.prepare(`
      INSERT INTO photo_sets (id, section, category_id, wb_folder, name, name_key,
        owner_id, owner_login, storage_prefix, storage_prefix_key, created_at, is_upscale_upload)
      VALUES (:id, :section, :categoryId, :wbFolder, :name, :nameKey,
        :ownerId, :ownerLogin, :storagePrefix, :prefixKey, :createdAt, :isUpscaleUpload)
    `);
    this.renameSetStatement = database.prepare(
      'UPDATE photo_sets SET name = :name, name_key = :nameKey WHERE id = :id',
    );
    this.deleteSetStatement = database.prepare('DELETE FROM photo_sets WHERE id = :id');
    // BINARY-сравнение UTF-8 — порядок кодов символов, как сортировка файлов в генерациях
    this.selectPhotosStatement = database.prepare(
      'SELECT * FROM photos WHERE set_id = :setId ORDER BY name',
    );
    this.selectPhotoStatement = database.prepare(
      'SELECT * FROM photos WHERE set_id = :setId AND id = :id',
    );
    this.selectPhotoByIdStatement = database.prepare('SELECT * FROM photos WHERE id = :id');
    this.selectPhotoSourcesByIdsStatement = database.prepare(`
      SELECT p.id, p.set_id, p.name, p.storage_key, p.mime_type,
        s.section, s.is_upscale_upload, s.wb_folder, s.name AS set_name, c.name AS category_name
      FROM photos p
      JOIN photo_sets s ON s.id = p.set_id
      JOIN gallery_categories c ON c.id = s.category_id
      WHERE p.id IN (SELECT value FROM json_each(:ids))
    `);
    this.selectPhotoByNameStatement = database.prepare(
      'SELECT id FROM photos WHERE set_id = :setId AND name_key = :nameKey',
    );
    this.countSetPhotosStatement = database.prepare(
      'SELECT count(*) AS total FROM photos WHERE set_id = :setId',
    );
    this.sumSizesStatement = database.prepare(SELECT_USED_BYTES);
    this.insertPhotoStatement = database.prepare(`
      INSERT INTO photos (id, set_id, name, name_key, storage_key, mime_type, size, created_at)
      VALUES (:id, :setId, :name, :nameKey, :storageKey, :mimeType, :size, :createdAt)
      RETURNING *
    `);
    this.deletePhotoStatement = database.prepare('DELETE FROM photos WHERE id = :id');
  }

  async findAll(): Promise<PhotoSetRecordType[]> {
    return this.selectAllStatement.all().map(toPhotoSet);
  }

  async findById(id: string): Promise<PhotoSetRecordType | null> {
    return toPhotoSetOrNull(this.selectByIdStatement.get({ id }));
  }

  async create({
    section,
    categoryId,
    wbFolder,
    name,
    ownerId,
    ownerLogin,
    storagePrefix,
    isUpscaleUpload,
  }: NewPhotoSetType): Promise<CreatePhotoSetResultType> {
    return this.database.transaction((): CreatePhotoSetResultType => {
      const location = { section, categoryId, wbFolder: wbFolder ?? '' };
      const nameKey = toNameKey(name);
      const prefixKey = toNameKey(storagePrefix);

      if (this.selectCategoryStatement.get({ categoryId }) === undefined)
        return 'category-not-found';
      if (this.selectIdByNameStatement.get({ ...location, nameKey }) !== undefined)
        return 'name-taken';
      if (this.selectIdByPrefixStatement.get({ prefixKey }) !== undefined) return 'prefix-taken';

      const id = randomUUID();
      this.insertSetStatement.run({
        id,
        ...location,
        name,
        nameKey,
        ownerId,
        ownerLogin,
        storagePrefix,
        prefixKey,
        isUpscaleUpload: isUpscaleUpload ? 1 : 0,
        createdAt: Date.now(),
      });

      // с названием подкатегории и пустыми итогами
      return toPhotoSet(this.selectByIdStatement.get({ id }));
    });
  }

  async rename(id: string, name: string): Promise<RenamePhotoSetResultType> {
    return this.database.transaction((): RenamePhotoSetResultType => {
      const current = toPhotoSetOrNull(this.selectByIdStatement.get({ id }));
      if (!current) return 'set-not-found';

      const nameKey = toNameKey(name);
      const holder = this.selectIdByNameStatement.get({
        section: current.section,
        categoryId: current.categoryId,
        wbFolder: current.wbFolder ?? '',
        nameKey,
      });

      // своё же название в другом регистре — не занято
      if (holder !== undefined && idRowSchema.parse(holder).id !== id) return 'name-taken';
      this.renameSetStatement.run({ id, name, nameKey });

      return toPhotoSet(this.selectByIdStatement.get({ id }));
    });
  }

  async delete(id: string): Promise<boolean> {
    return Number(this.deleteSetStatement.run({ id }).changes) > 0;
  }

  async findPhotos(setId: string): Promise<PhotoRecordType[]> {
    return this.selectPhotosStatement.all({ setId }).map(toPhoto);
  }

  async findPhoto(setId: string, photoId: string): Promise<PhotoRecordType | null> {
    return toPhotoOrNull(this.selectPhotoStatement.get({ setId, id: photoId }));
  }

  async findPhotoById(photoId: string): Promise<PhotoRecordType | null> {
    return toPhotoOrNull(this.selectPhotoByIdStatement.get({ id: photoId }));
  }

  async findPhotoSourcesByIds(
    photoIds: readonly string[],
  ): Promise<PickedGalleryPhotoSourceType[]> {
    return this.selectPhotoSourcesByIdsStatement
      .all({ ids: JSON.stringify(photoIds) })
      .map((row) => {
        const photo = photoSourceRowSchema.parse(row);
        const set = {
          section: photo.section,
          wbFolder: photo.wb_folder || null,
          categoryName: photo.category_name,
          name: photo.set_name,
        };

        return {
          id: photo.id,
          name: photo.name,
          storageKey: photo.storage_key,
          mimeType: photo.mime_type,
          setId: photo.set_id,
          section: photo.section,
          setName: toPhotoSetLabel(set),
          sourceFolder: photo.is_upscale_upload ? undefined : toPhotoSetPath(set).join('/'),
        };
      });
  }

  async addPhotos(
    setId: string,
    photos: NewPhotoType[],
    { maxTotalBytes, maxPhotosPerSet }: PhotoSetsLimitsType,
  ): Promise<AddPhotosResultType> {
    return this.database.transaction((): AddPhotosResultType => {
      if (this.selectByIdStatement.get({ id: setId }) === undefined)
        return { status: 'set-not-found' };

      const fresh: NewPhotoType[] = [];
      const duplicates: NewPhotoType[] = [];
      for (const photo of photos)
        (this.selectPhotoByNameStatement.get({ setId, nameKey: toNameKey(photo.name) })
          ? duplicates
          : fresh
        ).push(photo);

      const count = totalRowSchema.parse(this.countSetPhotosStatement.get({ setId })).total;
      if (count + fresh.length > maxPhotosPerSet) return { status: 'set-full' };

      const usedBytes = totalRowSchema.parse(this.sumSizesStatement.get()).total;
      const addingBytes = fresh.reduce((sum, { size }) => sum + size, 0);
      if (usedBytes + addingBytes > maxTotalBytes) return { status: 'storage-full' };

      const createdAt = Date.now();

      return {
        status: 'added',
        duplicates,
        photos: fresh.map((photo) =>
          toPhoto(
            this.insertPhotoStatement.get({
              id: randomUUID(),
              setId,
              name: photo.name,
              nameKey: toNameKey(photo.name),
              storageKey: photo.storageKey,
              mimeType: photo.mimeType,
              size: photo.size,
              createdAt,
            }),
          ),
        ),
      };
    });
  }

  async deletePhotos(ids: string[]): Promise<void> {
    this.database.transaction(() => {
      for (const id of ids) this.deletePhotoStatement.run({ id });
    });
  }

  async getUsedBytes(): Promise<number> {
    return totalRowSchema.parse(this.sumSizesStatement.get()).total;
  }
}
