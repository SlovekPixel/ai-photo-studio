import { Empty, theme } from 'antd';
import styled from 'styled-components';
import type { PhotoSelectionType, SelectablePhotoType } from '~/hooks/usePhotoSelection';
import { LazyPhoto, type LoadFileType } from './LazyPhoto';
import { useShownCount } from '~/hooks/useShownCount';
import { ShowMore } from './ShowMore';

interface PhotoGridProps<T extends SelectablePhotoType> {
  photos: T[];
  /** Путь файла фото для loadFile. */
  pathOf: (photo: T) => string;
  loadFile: LoadFileType;
  selection: PhotoSelectionType<T>;
  /** Подписывать фото именем файла. */
  showNames?: boolean;
  emptyText?: string;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
`;

const Tile = styled.figure`
  min-width: 0;
  margin: 0;
`;

const Caption = styled.figcaption`
  overflow: hidden;
  margin-top: 4px;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

/** Все фото сразу — сеткой крупных плиток; длинная сетка дорисовывается по мере прокрутки. */
export const PhotoGrid = <T extends SelectablePhotoType>({
  photos,
  pathOf,
  loadFile,
  selection,
  showNames = true,
  emptyText = 'Пусто',
}: PhotoGridProps<T>) => {
  const { token } = theme.useToken();
  const { shown, showMore } = useShownCount();

  if (photos.length === 0) return <Empty description={emptyText} />;

  return (
    <>
      <Grid>
        {photos.slice(0, shown).map((photo) => (
          <Tile key={photo.id}>
            <LazyPhoto
              path={pathOf(photo)}
              alt={photo.name}
              loadFile={loadFile}
              selection={{
                selected: selection.isSelected(photo),
                active: selection.active,
                label: `Выбрать «${photo.name}»`,
                onToggle: () => selection.toggle(photo),
              }}
            />
            {showNames ? (
              <Caption title={photo.name} style={{ color: token.colorTextSecondary }}>
                {photo.name}
              </Caption>
            ) : null}
          </Tile>
        ))}
      </Grid>
      {shown < photos.length ? <ShowMore key={shown} onShow={showMore} /> : null}
    </>
  );
};
