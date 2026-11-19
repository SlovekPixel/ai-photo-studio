import EyeOutlined from '@ant-design/icons/es/icons/EyeOutlined';
import { useInViewport } from 'ahooks';
import { Checkbox, Image, Spin, theme, Typography } from 'antd';
import { type CSSProperties, type ReactNode, useRef } from 'react';
import styled from 'styled-components';
import { useBlobUrl } from '~/hooks/useBlobUrl';
import { PRELOAD_MARGIN } from './preloadMargin';

/** Файл фото по пути API: fetch с access-токеном — <img> его слать не умеет. */
export type LoadFileType = (path: string, signal: AbortSignal) => Promise<Blob>;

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
}

const IMAGE_STYLES = {
  root: { width: '100%', height: '100%' },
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

const PlaceholderBox = styled.div`
  max-width: 100%;
  padding: 16px;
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
}: LazyPhotoProps) => {
  const { token } = theme.useToken();
  const frameRef = useRef<HTMLDivElement>(null);
  const [visible] = useInViewport(frameRef, { rootMargin: PRELOAD_MARGIN });
  const shownPath = visible ? path : null;
  const { url, failed } = useBlobUrl(shownPath, (signal) => loadFile(shownPath!, signal));
  const selecting = selection?.active ?? false;

  const renderContent = () => {
    if (!path) return <PlaceholderBox>{placeholder}</PlaceholderBox>;
    if (url)
      return (
        <Image src={url} alt={alt} styles={IMAGE_STYLES} preview={selecting ? false : PREVIEW} />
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
        cursor: selecting ? 'pointer' : undefined,
      }}
      onClick={selecting ? selection?.onToggle : undefined}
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
