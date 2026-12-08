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

// небольшие плитки, как в ленте генераций: на экране сразу много фото
const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 8px;
`;

const Tile = styled.figure`
  min-width: 0;
  margin: 0;
`;

const Caption = styled.figcaption`
  overflow: hidden;
  margin-top: 2px;
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

/** Все фото сразу — сеткой небольших плиток; длинная сетка дорисовывается по мере прокрутки. */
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
              thumbnail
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
