import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import { ConfigProvider, Tree, type TreeDataNode } from 'antd';
import { type Key, useMemo, useState } from 'react';
import type { CategoryType, PhotoSetType } from 'types/gallery';
import {
  ancestorsOf,
  childrenOf,
  folderKey,
  folderTitle,
  type GalleryFolderType,
  ROOT_FOLDER,
} from '../_helpers/galleryFolders';

interface FolderTreeProps {
  categories: CategoryType[];
  sets: PhotoSetType[];
  selected: GalleryFolderType;
  onSelect: (folder: GalleryFolderType) => void;
}

type FolderNodeType = TreeDataNode & { folder: GalleryFolderType };

// дерево — единственная навигация галереи: крупный шрифт и высокие строки
const TREE_THEME = { token: { fontSize: 16 }, components: { Tree: { titleHeight: 34 } } };

const toNodes = (
  parent: GalleryFolderType,
  categories: CategoryType[],
  sets: PhotoSetType[],
): FolderNodeType[] =>
  childrenOf(parent, categories, sets).map((folder) => ({
    key: folderKey(folder),
    title: folderTitle(folder),
    folder,
    ...(folder.kind === 'set'
      ? { isLeaf: true, icon: <PictureOutlined /> }
      : { children: toNodes(folder, categories, sets) }),
  }));

/**
 * Все папки галереи деревом — как каталоги на компьютере: разделы, подкатегории, папки WB и наборы.
 * Клик открывает папку и раскрывает её; путь к открытой папке раскрыт.
 */
export const FolderTree = ({ categories, sets, selected, onSelect }: FolderTreeProps) => {
  const treeData = useMemo(() => toNodes(ROOT_FOLDER, categories, sets), [categories, sets]);
  const selectedKey = folderKey(selected);
  const [expanded, setExpanded] = useState<Key[]>([]);
  const [expandedFor, setExpandedFor] = useState<string | null>(null);

  // Открыли папку по ссылке или из плиток — её путь раскрывается один раз, дальше дерево
  // сворачивают и раскрывают как угодно. Состояние правится прямо при рендере, без эффекта
  if (expandedFor !== selectedKey) {
    // и сама открытая папка: дерево — единственное место, где видно, что в ней
    const pathKeys = [...ancestorsOf(selected, categories), selected]
      .filter(({ kind }) => kind !== 'root' && kind !== 'set')
      .map(folderKey);
    setExpandedFor(selectedKey);
    setExpanded((current) => [...new Set([...current, ...pathKeys])]);
  }

  return (
    <ConfigProvider theme={TREE_THEME}>
      <Tree.DirectoryTree<FolderNodeType>
        aria-label="Папки галереи"
        treeData={treeData}
        selectedKeys={[selectedKey]}
        expandedKeys={expanded}
        expandAction="click"
        onExpand={setExpanded}
        onSelect={(_, { node }) => onSelect(node.folder)}
      />
    </ConfigProvider>
  );
};
