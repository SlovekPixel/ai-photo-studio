import type { AuthUserType } from 'types/auth';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';
import type { ResultRunRecordType } from '~/modules/gallery/domain/types/result-run.type';

/** Смотрят наборы все вошедшие, а догружать фото и удалять набор — только автор и администратор. */
export const canManagePhotoSet = (
  user: AuthUserType,
  set: Pick<PhotoSetRecordType, 'ownerId'>,
): boolean => user.isAdmin || user.id === set.ownerId;

/**
 * Генерацию удаляют целиком, вместе с историей, — поэтому правило то же, что в modules/generations:
 * автор и администратор, а не автор набора, куда легли результаты. Так же — и её результаты по одному.
 */
export const canDeleteResultRun = (
  user: AuthUserType,
  run: Pick<ResultRunRecordType, 'ownerId'>,
): boolean => user.isAdmin || user.id === run.ownerId;
