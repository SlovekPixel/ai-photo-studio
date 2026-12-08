import EyeOutlined from '@ant-design/icons/es/icons/EyeOutlined';
import { useInViewport } from 'ahooks';
import { Checkbox, Image, Spin, theme, Typography } from 'antd';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import styled from 'styled-components';
import { useBlobUrl } from '~/hooks/useBlobUrl';
import { type LoadFileType, loadOriginalPhoto } from './photoPreload';
import { PRELOAD_MARGIN } from './preloadMargin';
import { usePhotoPreload } from './usePhotoPreload';

export type { LoadFileType } from './photoPreload';

export interface LazyPhotoSelectionType {
  selected: boolean;
  /** Выбрано хоть одно фото — клик по фото выбирает, а не открывает его. */
  active: boolean;
  /** Подпись галочки для экранного диктора: «Выбрать «a.png»». */
  label: string;
  onToggle: () => void;
}

interface LazyPhotoProps {
  /** Путь файла для loadFile; null — файла больше нет. */
  path: string | null;
  alt: string;
  loadFile: LoadFileType;
  /** Что показать, когда файла нет: удалён, не получился, ещё не готов. */
  placeholder?: ReactNode;
  /** Что показать, если файл не загрузился. */
  failedText?: string;
  /** Галочка выбора; нет — фото только смотрят. */
  selection?: LazyPhotoSelectionType;
  /** Высота не больше — чтобы крупное фото целиком помещалось на экране. */
  maxHeight?: CSSProperties['maxHeight'];
  /** Клик открывает своё окно вместо просмотра на весь экран — и у фото, и у заглушки. */
  onOpen?: () => void;
  /** Маленькая плитка ленты: заглушка без полей. */
  compact?: boolean;
  /** Для плитки нужна миниатюра. Оригинал можно догрузить в фоне после её показа. */
  thumbnail?: boolean;
}

// Фото растянуто ровно по рамке и вписано в неё целиком. Высота рамки вычисляется из пропорций и maxHeight,
// а не задана явно — «height: 100%» от неё браузер не считает, и фото выше рамки обрезалось бы снизу
const IMAGE_STYLES = {
  root: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  image: { width: '100%', height: '100%', objectFit: 'contain' },
} satisfies Record<string, CSSProperties>;
// при наведении — только значок, без подписи
const PREVIEW = { cover: <EyeOutlined /> };

const Frame = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 3 / 4;
  overflow: hidden;
`;

const PlaceholderBox = styled.div<{ $compact: boolean }>`
  max-width: 100%;
  padding: ${({ $compact }) => ($compact ? '4px' : '16px')};
  text-align: center;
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

  ${Frame}:hover &,
  &:focus-within {
    opacity: 1;
  }

  @media (hover: none) {
    opacity: 1;
  }
`;

/**
 * Крупное фото в рамке 3:4. Файл качается, только когда рамка рядом с экраном; клик открывает фото
 * на весь экран, галочка — выбирает.
 */
export const LazyPhoto = ({
  path,
  alt,
  loadFile,
  placeholder = <Typography.Text type="secondary">Файла нет</Typography.Text>,
  failedText = 'Не загрузилось',
  selection,
  maxHeight,
  onOpen,
  compact = false,
  thumbnail = false,
}: LazyPhotoProps) => {
  const { token } = theme.useToken();
  const frameRef = useRef<HTMLDivElement>(null);
  const [visible] = useInViewport(frameRef, { rootMargin: PRELOAD_MARGIN });
  const [viewing, setViewing] = useState(false);
  const shownPath = visible && path ? (thumbnail ? `${path}?preview=1` : path) : null;
  const { url, failed } = useBlobUrl(shownPath, (signal) =>
    thumbnail ? loadFile(shownPath!, signal) : loadOriginalPhoto(shownPath!, signal, loadFile),
  );
  usePhotoPreload(frameRef, visible && thumbnail && url ? path : null, loadFile);
  const original = useBlobUrl(thumbnail && viewing ? path : null, (signal) =>
    loadOriginalPhoto(path!, signal, loadFile),
  );
  const selecting = selection?.active ?? false;
  const preview = thumbnail
    ? { ...PREVIEW, onOpenChange: setViewing, src: original.url ?? url ?? undefined }
    : PREVIEW;

  const renderContent = () => {
    if (!path) return <PlaceholderBox $compact={compact}>{placeholder}</PlaceholderBox>;
    if (url)
      return (
        <Image
          src={url}
          alt={alt}
          styles={IMAGE_STYLES}
          preview={selecting || onOpen ? false : preview}
        />
      );
    if (failed) return <Typography.Text type="secondary">{failedText}</Typography.Text>;

    return <Spin />;
  };

  return (
    <Frame
      ref={frameRef}
      style={{
        maxHeight,
        background: token.colorFillQuaternary,
        borderRadius: token.borderRadiusLG,
        outline: selection?.selected ? `3px solid ${token.colorPrimary}` : undefined,
        outlineOffset: -3,
        cursor: selecting || onOpen ? 'pointer' : undefined,
      }}
      // своё окно открывается всегда; иначе, пока что-то выбрано, клик выбирает
      onClick={onOpen ?? (selecting ? selection?.onToggle : undefined)}
      {...(onOpen
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `Открыть «${alt}»`,
            onKeyDown: (event: React.KeyboardEvent) => {
              if (
                event.target === event.currentTarget &&
                (event.key === 'Enter' || event.key === ' ')
              )
                onOpen();
            },
          }
        : {})}
    >
      {renderContent()}
      {selection ? (
        <Check
          $visible={selection.selected || selecting}
          onClick={(event) => event.stopPropagation()}
        >
          <Checkbox
            checked={selection.selected}
            aria-label={selection.label}
            onChange={selection.onToggle}
          />
        </Check>
      ) : null}
    </Frame>
  );
};
