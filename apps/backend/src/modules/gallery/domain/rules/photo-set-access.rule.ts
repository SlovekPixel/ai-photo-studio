import type { AuthUserType } from 'types/auth';
import type { ResultRunRecordType } from '~/modules/gallery/domain/types/result-run.type';

/**
 * Галерею смотрят все вошедшие, а меняют — подкатегории, наборы и их фото — только администратор.
 * Результаты генераций — по своему правилу: canDeleteResultRun.
 */
export const canManageGallery = (user: Pick<AuthUserType, 'isAdmin'>): boolean => user.isAdmin;

/**
 * Генерацию удаляют целиком, вместе с историей, — поэтому правило то же, что в modules/generations:
 * автор и администратор, а не автор набора, куда легли результаты. Так же — и её результаты по одному.
 */
export const canDeleteResultRun = (
  user: AuthUserType,
  run: Pick<ResultRunRecordType, 'ownerId'>,
): boolean => user.isAdmin || user.id === run.ownerId;
