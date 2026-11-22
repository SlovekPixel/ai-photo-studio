import { extname } from 'node:path';
import type { ImageMimeType } from 'constants/images';
import { LOGO_STORAGE_FOLDER } from 'constants/logo-overlay';
import type { AuthUserType } from 'types/auth';
import type { LogoRunRecordType } from '~/modules/logo-overlay/domain/types/logo-run.type';

/** Папка запуска в бакете: logo-overlays/<ID запуска>. */
export const toLogoRunPrefix = (runId: string): string => `${LOGO_STORAGE_FOLDER}/${runId}`;

export const toLogoFileKey = (prefix: string, name: string): string => `${prefix}/${name}`;

/** Запуск видят его автор и администратор; для остальных его нет. */
export const canSeeLogoRun = (user: AuthUserType, run: Pick<LogoRunRecordType, 'ownerId'>) =>
  user.isAdmin || run.ownerId === user.id;

/**
 * Имя под повтор: «a.png», 2 → «a_2.png» — как в приложении (stem_index.suffix). В папке с подпапками
 * имена файлов повторяются, а в запуске имя одно на файл.
 */
export const toNumberedFileName = (name: string, number: number): string => {
  const extension = extname(name);

  return `${name.slice(0, name.length - extension.length)}_${number}${extension}`;
};

/** Ключ имени в запуске: без учёта регистра — как в галерее и на Windows. */
export const toLogoNameKey = (name: string): string => name.normalize('NFC').toLowerCase();

/**
 * Формат фото с логотипом — по расширению, как в приложении: .jpg и .jpeg — JPEG, .webp — WebP, остальное — PNG.
 * Имя и формат файла так не разойдутся, даже если внутри .jpg лежал PNG.
 */
export const toLogoOutputMimeType = (name: string): ImageMimeType => {
  const extension = extname(name).toLowerCase();
  if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg';
  if (extension === '.webp') return 'image/webp';

  return 'image/png';
};
