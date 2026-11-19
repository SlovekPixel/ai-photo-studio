import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { AuthUserType } from 'types/auth';
import type {
  CategoryType,
  PhotoSetType,
  PhotoType,
  ResultRunType,
  StorageUsageType,
} from 'types/gallery';
import {
  canDeleteResultRun,
  canManageGallery,
} from '~/modules/gallery/domain/rules/photo-set-access.rule';
import { toPhotoSetPath } from '~/modules/gallery/domain/rules/photo-set-storage.rule';
import type {
  CategoryRecordType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

/** Набор → ответ API. Права считаются для того, кто спрашивает: фронт по ним прячет кнопки. */
export const toPhotoSet = (set: PhotoSetRecordType, user: AuthUserType): PhotoSetType => ({
  id: set.id,
  name: set.name,
  section: set.section,
  categoryId: set.categoryId,
  wbFolder: set.wbFolder,
  path: toPhotoSetPath(set),
  ownerLogin: set.ownerLogin,
  canManage: canManageGallery(user),
  photosCount: set.photosCount,
  totalBytes: set.totalBytes,
  runsCount: set.runsCount,
  createdAt: set.createdAt.toISOString(),
});

export const toCategory = ({ id, name, setsCount }: CategoryRecordType): CategoryType => ({
  id,
  name,
  setsCount,
});

/** Ключ в хранилище наружу не отдаётся: файл берётся по ID фото. */
export const toPhoto = ({ id, name, size }: PhotoRecordType): PhotoType => ({ id, name, size });

export const toStorageUsage = (usedBytes: number): StorageUsageType => ({
  usedBytes,
  limitBytes: PHOTO_STORAGE_LIMIT_BYTES,
});

/** Генерация → ответ API; canDelete — для того, кто спрашивает. */
export const toResultRun = (run: ResultRunRecordType, user: AuthUserType): ResultRunType => ({
  id: run.id,
  name: run.name,
  folder: run.folder,
  workflow: run.workflow,
  ownerLogin: run.ownerLogin,
  canDelete: canDeleteResultRun(user, run),
  filesCount: run.filesCount,
  totalBytes: run.totalBytes,
  createdAt: run.createdAt.toISOString(),
});

/** Результат показывается так же, как фото: ID, путь внутри папки генерации, размер. */
export const toResultFile = ({ id, name, size }: ResultFileRecordType): PhotoType => ({
  id,
  name,
  size,
});
