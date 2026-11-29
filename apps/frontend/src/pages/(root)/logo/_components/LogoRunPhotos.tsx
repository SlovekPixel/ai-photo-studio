import { Flex, Spin } from 'antd';
import type { LogoRunDetailsType } from 'types/logo-overlay';
import { PhotoGrid } from '~/components/photos/PhotoGrid';
import { SelectionBar } from '~/components/photos/SelectionBar';
import type { DownloadablePhotoType } from '~/helpers/downloadSelectedPhotos';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { getLogoFileBlob, toLogoFilePath } from '../_api';

interface LogoRunPhotosProps {
  run: LogoRunDetailsType | undefined;
  loading: boolean;
  downloading: boolean;
  onDownload: (photos: DownloadablePhotoType[]) => void;
  /** Ошибка — исключением: выбор остаётся. */
  onDelete: (fileIds: string[]) => Promise<void>;
}

const NOTHING: LogoRunDetailsType['files'] = [];

/** Фото раскрытого запуска — небольшими плитками: выбрать, скачать или удалить. */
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
  const pathOf = ({ id }: (typeof photos)[number]) => toLogoFilePath(run.id, id);

  return (
    <Flex vertical gap="small">
      <SelectionBar
        total={photos.length}
        selectedCount={selection.selected.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
        onDownload={() =>
          onDownload(selection.selected.map((photo) => ({ ...photo, path: pathOf(photo) })))
        }
        downloading={downloading}
        onDelete={async () => {
          await onDelete(ids());
          selection.clear();
        }}
      />
      <PhotoGrid
        photos={photos}
        pathOf={pathOf}
        loadFile={getLogoFileBlob}
        selection={selection}
        emptyText="В запуске нет фото"
      />
    </Flex>
  );
};
