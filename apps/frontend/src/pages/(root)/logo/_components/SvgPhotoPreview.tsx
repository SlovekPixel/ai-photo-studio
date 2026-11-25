import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import styled from 'styled-components';
import { type SvgPlacementType, toSvgPlacement } from 'constants/logo-overlay';

export interface ImageSizeType {
  width: number;
  height: number;
}

interface SvgPhotoPreviewProps {
  photoUrl: string;
  photoName: string;
  photoSize: ImageSizeType | null;
  overlayUrl: string | null;
  aspectRatio: number | undefined;
  placement: SvgPlacementType | null;
  disabled: boolean;
  onLoad: (size: ImageSizeType) => void;
  onError: () => void;
  onPlacementChange: (placement: SvgPlacementType) => void;
}

interface DragType {
  pointerId: number;
  startX: number;
  startY: number;
  travelX: number;
  travelY: number;
  placement: SvgPlacementType;
}

const Stage = styled.div`
  position: relative;
  display: inline-block;
  max-width: 100%;
  line-height: 0;
  user-select: none;
`;

const Photo = styled.img`
  display: block;
  max-width: 100%;
  max-height: 480px;
  border-radius: 8px;
`;

const Overlay = styled.button`
  position: absolute;
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: move;
  touch-action: none;

  &:hover:not(:disabled),
  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }

  &:disabled {
    cursor: default;
  }
`;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const toPercent = (part: number, total: number) => `${(part / total) * 100}%`;

const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
} as const;

export const SvgPhotoPreview = ({
  photoUrl,
  photoName,
  photoSize,
  overlayUrl,
  aspectRatio,
  placement,
  disabled,
  onLoad,
  onError,
  onPlacementChange,
}: SvgPhotoPreviewProps) => {
  const photoRef = useRef<HTMLImageElement>(null);
  const drag = useRef<DragType | null>(null);
  const layout =
    photoSize && aspectRatio && placement
      ? toSvgPlacement(photoSize.width, photoSize.height, aspectRatio, placement)
      : null;

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const photo = photoRef.current?.getBoundingClientRect();
    if (event.button !== 0 || !event.isPrimary || !photo || !photoSize || !layout || !placement)
      return;

    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      travelX: photo.width * (1 - layout.width / photoSize.width),
      travelY: photo.height * (1 - layout.height / photoSize.height),
      placement,
    };
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;

    const { travelX, travelY, startX, startY, placement } = current;
    onPlacementChange({
      ...placement,
      x: travelX > 0 ? clamp(placement.x + (event.clientX - startX) / travelX) : placement.x,
      y: travelY > 0 ? clamp(placement.y + (event.clientY - startY) / travelY) : placement.y,
    });
  };

  const moveByKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!placement || !Object.hasOwn(ARROWS, event.key)) return;

    event.preventDefault();
    const [dx, dy] = ARROWS[event.key as keyof typeof ARROWS];
    const step = event.shiftKey ? 0.1 : 0.01;
    onPlacementChange({
      ...placement,
      x: clamp(placement.x + dx * step),
      y: clamp(placement.y + dy * step),
    });
  };

  return (
    <Stage>
      <Photo
        ref={photoRef}
        src={photoUrl}
        alt={photoName}
        draggable={false}
        onLoad={({ currentTarget }) =>
          onLoad({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })
        }
        onError={onError}
      />
      {overlayUrl && photoSize && layout ? (
        <Overlay
          type="button"
          aria-label="Положение SVG на фото"
          disabled={disabled}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={moveByKey}
          style={{
            left: toPercent(layout.left, photoSize.width),
            top: toPercent(layout.top, photoSize.height),
            width: toPercent(layout.width, photoSize.width),
            height: toPercent(layout.height, photoSize.height),
          }}
        >
          <img
            src={overlayUrl}
            alt=""
            draggable={false}
            style={{ display: 'block', width: '100%', height: '100%', pointerEvents: 'none' }}
          />
        </Overlay>
      ) : null}
    </Stage>
  );
};
