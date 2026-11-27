import {
  GALLERY_SECTION_TITLES,
  GALLERY_SECTIONS,
  type GallerySectionName,
  WB_FOLDER_TITLES,
  WB_FOLDERS,
  type WbFolderName,
} from 'constants/gallery';
import type { CategoryType, PhotoSetLocationType, PhotoSetType } from 'types/gallery';

/**
 * Папка галереи: корень, раздел, подкатегория в разделе, папка контента WB или сам набор.
 * Набор — лист дерева; остальные папки показывают, что в них лежит.
 */
export type GalleryFolderType =
  | { kind: 'root' }
  | { kind: 'section'; section: GallerySectionName }
  | { kind: 'category'; section: GallerySectionName; category: CategoryType }
  | { kind: 'wbFolder'; category: CategoryType; wbFolder: WbFolderName }
  | { kind: 'set'; set: PhotoSetType };

export const ROOT_FOLDER: GalleryFolderType = { kind: 'root' };

/** Ключ папки — в дереве и для сравнения. */
export const folderKey = (folder: GalleryFolderType): string => {
  switch (folder.kind) {
    case 'root':
      return 'root';
    case 'section':
      return `section:${folder.section}`;
    case 'category':
      return `category:${folder.section}:${folder.category.id}`;
    case 'wbFolder':
      return `wb:${folder.category.id}:${folder.wbFolder}`;
    case 'set':
      return `set:${folder.set.id}`;
  }
};

export const folderTitle = (folder: GalleryFolderType): string => {
  switch (folder.kind) {
    case 'root':
      return 'Библиотека';
    case 'section':
      return GALLERY_SECTION_TITLES[folder.section];
    case 'category':
      return folder.category.name;
    case 'wbFolder':
      return WB_FOLDER_TITLES[folder.wbFolder];
    case 'set':
      return folder.set.name;
  }
};

const isSection = (value: string | null): value is GallerySectionName =>
  (GALLERY_SECTIONS as readonly (string | null)[]).includes(value);
const isWbFolder = (value: string | null): value is WbFolderName =>
  (WB_FOLDERS as readonly (string | null)[]).includes(value);

/**
 * Папка из адреса: ?section=&category=&wb=&set= — набор важнее. Удалённое уводит в ближайшую живую папку:
 * у набора в адресе и его место, так что пропавший набор открывает свою подкатегорию.
 */
export const folderFromParams = (
  params: URLSearchParams,
  categories: readonly CategoryType[],
  sets: readonly PhotoSetType[],
): GalleryFolderType => {
  const set = sets.find(({ id }) => id === params.get('set'));
  if (set) return { kind: 'set', set };

  const section = params.get('section');
  if (!isSection(section)) return ROOT_FOLDER;

  const category = categories.find(({ id }) => id === params.get('category'));
  if (!category) return { kind: 'section', section };

  const wbFolder = params.get('wb');
  if (section === 'wb' && isWbFolder(wbFolder)) return { kind: 'wbFolder', category, wbFolder };

  return { kind: 'category', section, category };
};

const locationParams = ({ section, categoryId, wbFolder }: PhotoSetLocationType) => {
  const params = new URLSearchParams({ section, category: categoryId });
  if (wbFolder) params.set('wb', wbFolder);

  return params;
};

export const folderToParams = (folder: GalleryFolderType): URLSearchParams => {
  switch (folder.kind) {
    case 'root':
      return new URLSearchParams();
    case 'section':
      return new URLSearchParams({ section: folder.section });
    case 'category':
      return locationParams({
        section: folder.section,
        categoryId: folder.category.id,
        wbFolder: null,
      });
    case 'wbFolder':
      return locationParams({
        section: 'wb',
        categoryId: folder.category.id,
        wbFolder: folder.wbFolder,
      });
    case 'set': {
      const params = locationParams(folder.set);
      params.set('set', folder.set.id);

      return params;
    }
  }
};

const isIn = (set: PhotoSetType, location: PhotoSetLocationType) =>
  set.section === location.section &&
  set.categoryId === location.categoryId &&
  set.wbFolder === location.wbFolder;

/** Наборы в папке — по названию. */
export const setsIn = (sets: readonly PhotoSetType[], location: PhotoSetLocationType) =>
  sets.filter((set) => isIn(set, location)).toSorted((a, b) => a.name.localeCompare(b.name, 'ru'));

/** Куда в этой папке ложится новый набор; null — наборы здесь не заводят. */
export const uploadLocationOf = (folder: GalleryFolderType): PhotoSetLocationType | null => {
  if (folder.kind === 'category' && folder.section === 'product')
    return { section: 'product', categoryId: folder.category.id, wbFolder: null };
  if (folder.kind === 'wbFolder')
    return { section: 'wb', categoryId: folder.category.id, wbFolder: folder.wbFolder };

  return null;
};

/** Что лежит в папке: подпапки или наборы — в том же порядке, что и в дереве. */
export const childrenOf = (
  folder: GalleryFolderType,
  categories: readonly CategoryType[],
  sets: readonly PhotoSetType[],
): GalleryFolderType[] => {
  switch (folder.kind) {
    case 'root':
      return GALLERY_SECTIONS.map((section) => ({ kind: 'section', section }));
    case 'section':
      return categories.map((category) => ({
        kind: 'category',
        section: folder.section,
        category,
      }));
    case 'category':
      return folder.section === 'wb'
        ? WB_FOLDERS.map((wbFolder) => ({ kind: 'wbFolder', category: folder.category, wbFolder }))
        : setsIn(sets, uploadLocationOf(folder)!).map((set) => ({ kind: 'set', set }));
    case 'wbFolder':
      return setsIn(sets, uploadLocationOf(folder)!).map((set) => ({ kind: 'set', set }));
    case 'set':
      return [];
  }
};

/** Путь от корня до папки — для хлебных крошек и раскрытия дерева. */
export const ancestorsOf = (
  folder: GalleryFolderType,
  categories: readonly CategoryType[],
): GalleryFolderType[] => {
  if (folder.kind === 'root') return [];
  if (folder.kind === 'section') return [ROOT_FOLDER];
  if (folder.kind === 'category')
    return [ROOT_FOLDER, { kind: 'section', section: folder.section }];
  if (folder.kind === 'wbFolder')
    return [
      ROOT_FOLDER,
      { kind: 'section', section: 'wb' },
      { kind: 'category', section: 'wb', category: folder.category },
    ];

  const { set } = folder;
  const category = categories.find(({ id }) => id === set.categoryId);
  if (!category) return [ROOT_FOLDER, { kind: 'section', section: set.section }];

  const categoryFolder: GalleryFolderType = { kind: 'category', section: set.section, category };

  return [
    ROOT_FOLDER,
    { kind: 'section', section: set.section },
    categoryFolder,
    ...(set.wbFolder
      ? [{ kind: 'wbFolder', category, wbFolder: set.wbFolder } satisfies GalleryFolderType]
      : []),
  ];
};
