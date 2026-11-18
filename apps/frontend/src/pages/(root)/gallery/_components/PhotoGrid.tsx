import EyeOutlined from '@ant-design/icons/es/icons/EyeOutlined';
import { useInViewport } from 'ahooks';
import { Checkbox, Empty, Image, Spin, theme, Typography } from 'antd';
import { type CSSProperties, useRef, useState } from 'react';
import styled from 'styled-components';
import type { PhotoType } from 'types/gallery';
import { usePhotoUrl } from '../_hooks/usePhotoUrl';

export interface PhotoSelectionType {
  /** Выбрано хоть одно фото — клик по фото выбирает, а не открывает его. */
  active: boolean;
  isSelected: (photo: PhotoType) => boolean;
  toggle: (photo: PhotoType) => void;
}

interface PhotoGridProps {
  /** Откуда брать файлы: фото набора или результаты генерации (toFilesPath). */
  filesPath: string;
  photos: PhotoType[];
  selection: PhotoSelectionType;
}

// Наборы — до тысяч фото: плитки дорисовываются порциями по мере прокрутки
const PAGE_SIZE = 60;
// файл качается чуть заранее, до появления на экране, а далеко ушедший — освобождает память
const PRELOAD_MARGIN = '800px 0px';

const IMAGE_STYLES = {
  root: { width: '100%', height: '100%' },
  image: { width: '100%', height: '100%', objectFit: 'contain' },
} satisfies Record<string, CSSProperties>;
// при наведении — только значок, без подписи
const PREVIEW = { cover: <EyeOutlined /> };

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
`;

const Tile = styled.figure`
  min-width: 0;
  margin: 0;
`;

const Frame = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 3 / 4;
  overflow: hidden;
`;

// Галочка видна при наведении, с клавиатуры и на сенсорных экранах; у выбранного фото — всегда
const Check = styled.div<{ $visible: boolean }>`
  position: absolute;
  top: 8px;
  left: 8px;
  /* над затемнением предпросмотра */
  z-index: 2;
  line-height: 0;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.15s;

  ${Tile}:hover &,
  &:focus-within {
    opacity: 1;
  }

  @media (hover: none) {
    opacity: 1;
  }
`;

const Caption = styled.figcaption`
  overflow: hidden;
  margin-top: 4px;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

interface PhotoTileProps {
  filesPath: string;
  photo: PhotoType;
  selection: PhotoSelectionType;
}

const PhotoTile = ({ filesPath, photo, selection }: PhotoTileProps) => {
  const { token } = theme.useToken();
  const frameRef = useRef<HTMLDivElement>(null);
  const [visible] = useInViewport(frameRef, { rootMargin: PRELOAD_MARGIN });
  const { url, failed } = usePhotoUrl(filesPath, visible ? photo.id : undefined);
  const selected = selection.isSelected(photo);

  return (
    <Tile>
      <Frame
        ref={frameRef}
        style={{
          background: token.colorFillQuaternary,
          borderRadius: token.borderRadiusLG,
          outline: selected ? `3px solid ${token.colorPrimary}` : undefined,
          outlineOffset: -3,
          cursor: selection.active ? 'pointer' : undefined,
        }}
        onClick={selection.active ? () => selection.toggle(photo) : undefined}
      >
        {url ? (
          <Image
            src={url}
            alt={photo.name}
            styles={IMAGE_STYLES}
            preview={selection.active ? false : PREVIEW}
          />
        ) : failed ? (
          <Typography.Text type="secondary">Не загрузилось</Typography.Text>
        ) : (
          <Spin />
        )}
        <Check $visible={selected || selection.active} onClick={(event) => event.stopPropagation()}>
          <Checkbox
            checked={selected}
            aria-label={`Выбрать «${photo.name}»`}
            onChange={() => selection.toggle(photo)}
          />
        </Check>
      </Frame>
      <Caption title={photo.name} style={{ color: token.colorTextSecondary }}>
        {photo.name}
      </Caption>
    </Tile>
  );
};

/** Показалась на экране — пора дорисовать следующую порцию. Новая порция — новый наблюдатель. */
const MoreTrigger = ({ onShow }: { onShow: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);

  useInViewport(ref, {
    rootMargin: PRELOAD_MARGIN,
    callback: (entry) => {
      if (entry.isIntersecting) onShow();
    },
  });

  return <div ref={ref} />;
};

/**
 * Все фото сразу — сеткой крупных плиток. Файл качается, только когда плитка рядом с экраном;
 * клик открывает фото на весь экран, галочка — выбирает.
 */
export const PhotoGrid = ({ filesPath, photos, selection }: PhotoGridProps) => {
  const [shown, setShown] = useState(PAGE_SIZE);

  if (photos.length === 0) return <Empty description="Пусто" />;

  return (
    <>
      <Grid>
        {photos.slice(0, shown).map((photo) => (
          <PhotoTile key={photo.id} filesPath={filesPath} photo={photo} selection={selection} />
        ))}
      </Grid>
      {shown < photos.length ? (
        <MoreTrigger key={shown} onShow={() => setShown((count) => count + PAGE_SIZE)} />
      ) : null}
    </>
  );
};
