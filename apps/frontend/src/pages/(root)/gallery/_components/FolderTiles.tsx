import FolderOutlined from '@ant-design/icons/es/icons/FolderOutlined';
import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import { Card, Empty, Flex, theme, Typography } from 'antd';
import { formatBytes } from '~/helpers/formatBytes';
import { folderKey, folderTitle, type GalleryFolderType } from '../_helpers/galleryFolders';

interface FolderTilesProps {
  folders: GalleryFolderType[];
  onOpen: (folder: GalleryFolderType) => void;
}

const GRID_STYLE = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
  gap: 16,
} as const;

const describe = (folder: GalleryFolderType) =>
  folder.kind === 'set'
    ? `${folder.set.photosCount} фото · ${formatBytes(folder.set.totalBytes)}`
    : null;

/** Что лежит в папке — плитками; клик открывает. */
export const FolderTiles = ({ folders, onOpen }: FolderTilesProps) => {
  const { token } = theme.useToken();

  if (folders.length === 0) return <Empty description="Пусто" />;

  return (
    <div style={GRID_STYLE}>
      {folders.map((folder) => {
        const meta = describe(folder);

        return (
          <Card
            key={folderKey(folder)}
            size="small"
            hoverable
            role="link"
            tabIndex={0}
            aria-label={folderTitle(folder)}
            onClick={() => onOpen(folder)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onOpen(folder);
            }}
          >
            <Flex align="center" gap="small">
              {folder.kind === 'set' ? (
                <PictureOutlined style={{ fontSize: 20, color: token.colorPrimary }} />
              ) : (
                <FolderOutlined style={{ fontSize: 20, color: token.colorWarning }} />
              )}
              <Flex vertical style={{ minWidth: 0 }}>
                <Typography.Text strong ellipsis={{ tooltip: folderTitle(folder) }}>
                  {folderTitle(folder)}
                </Typography.Text>
                {meta ? <Typography.Text type="secondary">{meta}</Typography.Text> : null}
              </Flex>
            </Flex>
          </Card>
        );
      })}
    </div>
  );
};
