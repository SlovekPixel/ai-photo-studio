import { GALLERY_SECTION_TITLES, WB_FOLDER_TITLES } from 'constants/gallery';
import type {
  PhotoSetLocationType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';

/**
 * Названия наборов и имена фото сравниваются без учёта регистра: ключи S3 регистр различают,
 * а на Windows, куда фото попадут при скачивании и в результатах генераций, a.jpg и A.JPG — один файл.
 */
export const toNameKey = (name: string): string => name.toLowerCase();

/** Папки галереи над набором: раздел, подкатегория и у контента WB — «Воронки» или «Обложки». */
export const toLocationFolders = (
  { section, wbFolder }: Pick<PhotoSetLocationType, 'section' | 'wbFolder'>,
  categoryName: string,
): string[] => [
  GALLERY_SECTION_TITLES[section],
  categoryName,
  ...(wbFolder ? [WB_FOLDER_TITLES[wbFolder]] : []),
];

type PhotoSetPathType = Pick<PhotoSetRecordType, 'section' | 'wbFolder' | 'categoryName' | 'name'>;

/** Путь набора в галерее — для хлебных крошек: «Исходные фото товара», «Джинсы», «PK-010». */
export const toPhotoSetPath = (set: PhotoSetPathType): string[] => [
  ...toLocationFolders(set, set.categoryName),
  set.name,
];

/**
 * Подпись набора там, где раздел и так понятен, — в генерациях и их истории: «Джинсы / PK-010»,
 * у контента WB — «Джинсы / Обложки / Лето».
 */
export const toPhotoSetLabel = (set: PhotoSetPathType): string =>
  toPhotoSetPath(set).slice(1).join(' / ');

/**
 * «Папка» набора в бакете — его путь в галерее при создании: «Исходные фото товара/Джинсы/PK-010».
 * Переименования её не меняют, поэтому папка с таким путём может уже принадлежать другому набору:
 * attempt > 1 — следующий свободный вариант, …/PK-010_2.
 */
export const toPhotoSetPrefix = (
  folders: readonly string[],
  setName: string,
  attempt = 1,
): string => [...folders, `${setName}${attempt > 1 ? `_${attempt}` : ''}`].join('/');

export const toPhotoKey = (setPrefix: string, fileName: string): string =>
  `${setPrefix}/${fileName}`;
