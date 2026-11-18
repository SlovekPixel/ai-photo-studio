import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import { Tree, type TreeDataNode } from 'antd';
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

/** Все папки галереи деревом: разделы, подкатегории, папки WB и наборы. Путь к открытой папке раскрыт. */
export const FolderTree = ({ categories, sets, selected, onSelect }: FolderTreeProps) => {
  const treeData = useMemo(() => toNodes(ROOT_FOLDER, categories, sets), [categories, sets]);
  const selectedKey = folderKey(selected);
  const [expanded, setExpanded] = useState<Key[]>([]);
  const [expandedFor, setExpandedFor] = useState<string | null>(null);

  // Открыли папку по ссылке или из плиток — её путь раскрывается один раз, дальше дерево
  // сворачивают и раскрывают как угодно. Состояние правится прямо при рендере, без эффекта
  if (expandedFor !== selectedKey) {
    const pathKeys = ancestorsOf(selected, categories)
      .filter(({ kind }) => kind !== 'root')
      .map(folderKey);
    setExpandedFor(selectedKey);
    setExpanded((current) => [...new Set([...current, ...pathKeys])]);
  }

  return (
    <Tree.DirectoryTree<FolderNodeType>
      aria-label="Папки галереи"
      treeData={treeData}
      selectedKeys={[selectedKey]}
      expandedKeys={expanded}
      expandAction="doubleClick"
      onExpand={setExpanded}
      onSelect={(_, { node }) => onSelect(node.folder)}
    />
  );
};
