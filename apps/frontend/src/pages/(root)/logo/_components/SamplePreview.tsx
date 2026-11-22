import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import { Button, Checkbox, Flex, theme, Typography } from 'antd';
import { IMAGE_EXTENSIONS } from 'constants/images';
import { toLogoPlacement } from 'constants/logo-overlay';
import { LOGO_OVERLAY_SVG } from 'constants/logo-overlay-svg';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import defaultSampleUrl from '~/assets/logo-sample.png';

/** Пример фото: своё или дефолтное (900×1200 из приложения). */
interface SampleType {
  url: string;
  /** Своё фото — object URL, его нужно освободить. */
  own: boolean;
}

interface SizeType {
  width: number;
  height: number;
}

const ACCEPT = IMAGE_EXTENSIONS.join(',');
const LOGO_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_OVERLAY_SVG)}`;
/** Превью — небольшое: фото целиком, без прокрутки. */
const PREVIEW_MAX_HEIGHT = 360;

// рамка — ровно по уменьшенному фото: логотип ставится в долях от неё, а что за краем — обрезается
const Stage = styled.div`
  position: relative;
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  border-radius: 8px;
  line-height: 0;
  user-select: none;
`;

const EmptyStage = styled.div`
  display: grid;
  place-items: center;
  width: 270px;
  max-width: 100%;
  height: ${PREVIEW_MAX_HEIGHT}px;
  border-radius: 8px;
`;

/** Доля от размера фото — с точностью, которой хватает и крупному фото. */
const percent = (value: number, total: number) =>
  `${Math.round((value / total) * 1_000_000) / 10_000}%`;

/**
 * Превью на примере фото: фото уменьшено и видно целиком, логотип — там же, где его положит бэкенд
 * (та же раскладка toLogoPlacement, в тех же долях). Под ним — настоящие размеры в пикселях.
 * Пример только для превью — никуда не отправляется.
 */
export const SamplePreview = () => {
  const { token } = theme.useToken();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sample, setSample] = useState<SampleType | null>(null);
  const [size, setSize] = useState<SizeType | null>(null);
  const [failed, setFailed] = useState(false);

  // своё фото сменилось или ушли со страницы — object URL больше не нужен
  useEffect(
    () => () => {
      if (sample?.own) URL.revokeObjectURL(sample.url);
    },
    [sample],
  );

  const show = (next: SampleType | null) => {
    setSize(null);
    setFailed(false);
    setSample(next);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // тот же файл, выбранный ещё раз, снова вызовет change
    event.target.value = '';
    if (file) show({ url: URL.createObjectURL(file), own: true });
  };

  const placement = size ? toLogoPlacement(size.height) : null;
  const usesDefault = sample !== null && !sample.own;

  return (
    <Flex vertical gap="small" align="start">
      <Checkbox
        checked={usesDefault}
        onChange={(event) =>
          show(event.target.checked ? { url: defaultSampleUrl, own: false } : null)
        }
      >
        Использовать дефолтное пример-фото
      </Checkbox>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={ACCEPT}
        aria-label="Пример фото для превью"
        onChange={handleFile}
      />
      <Button icon={<UploadOutlined />} onClick={() => inputRef.current?.click()}>
        Пример фото для превью
      </Button>
      <Typography.Text type={failed ? 'danger' : 'secondary'}>
        {failed
          ? 'Не удалось загрузить пример фото'
          : size
            ? `Пример: ${size.width}×${size.height} px`
            : 'Пример не загружен'}
      </Typography.Text>

      {sample && !failed ? (
        <Stage aria-label="Превью на примере фото" style={{ background: token.colorFillTertiary }}>
          <img
            src={sample.url}
            alt="Пример фото"
            draggable={false}
            style={{
              display: 'block',
              width: 'auto',
              height: 'auto',
              maxWidth: '100%',
              maxHeight: PREVIEW_MAX_HEIGHT,
            }}
            onLoad={(event) =>
              setSize({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            onError={() => setFailed(true)}
          />
          {placement && size ? (
            <img
              src={LOGO_URL}
              alt="Логотип"
              draggable={false}
              style={{
                position: 'absolute',
                top: percent(placement.top, size.height),
                left: percent(placement.left, size.width),
                width: percent(placement.width, size.width),
                height: percent(placement.height, size.height),
                maxWidth: 'none',
              }}
            />
          ) : null}
        </Stage>
      ) : (
        <EmptyStage style={{ background: token.colorFillTertiary }}>
          <Typography.Text type="secondary">Загрузите пример фото</Typography.Text>
        </EmptyStage>
      )}
      <Typography.Text type="secondary">
        {placement && size
          ? `Авто: ${placement.width}×${placement.height}px, сверху ${placement.top}px, ` +
            `лого слева ${placement.pillLeft}px (от высоты ${size.height}px)`
          : 'Загрузите пример фото.'}
      </Typography.Text>
    </Flex>
  );
};
