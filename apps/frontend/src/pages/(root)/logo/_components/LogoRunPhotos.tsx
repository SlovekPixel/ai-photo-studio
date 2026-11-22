import { Flex, Spin, Typography } from 'antd';
import type { LogoRunDetailsType } from 'types/logo-overlay';
import { PhotoGrid } from '~/components/photos/PhotoGrid';
import { SelectionBar } from '~/components/photos/SelectionBar';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { getLogoFileBlob, toLogoFilePath } from '../_api';

interface LogoRunPhotosProps {
  run: LogoRunDetailsType | undefined;
  loading: boolean;
  downloading: boolean;
  onDownload: (fileIds: string[]) => void;
  /** Ошибка — исключением: выбор остаётся. */
  onDelete: (fileIds: string[]) => Promise<void>;
}

const NOTHING: LogoRunDetailsType['files'] = [];

/** Фото выбранного архива — небольшими плитками: выбрать, скачать или удалить. */
export const LogoRunPhotos = ({
  run,
  loading,
  downloading,
  onDownload,
  onDelete,
}: LogoRunPhotosProps) => {
  const photos = run?.files ?? NOTHING;
  const selection = usePhotoSelection(run?.id ?? null, photos);

  if (!run)
    return loading ? (
      <Flex justify="center">
        <Spin />
      </Flex>
    ) : null;

  const ids = () => selection.selected.map(({ id }) => id);

  return (
    <Flex vertical gap="small">
      <Typography.Title level={5} style={{ margin: 0 }}>
        {run.name}
      </Typography.Title>
      <SelectionBar
        total={photos.length}
        selectedCount={selection.selected.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
        onDownload={() => onDownload(ids())}
        downloading={downloading}
        onDelete={async () => {
          await onDelete(ids());
          selection.clear();
        }}
      />
      <PhotoGrid
        photos={photos}
        pathOf={(photo) => toLogoFilePath(run.id, photo.id)}
        loadFile={getLogoFileBlob}
        selection={selection}
        emptyText="В архиве нет фото"
      />
    </Flex>
  );
};
