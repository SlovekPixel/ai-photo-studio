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

// превью 1:1: фото в натуральную величину, крупное — прокручивается
const StageWrap = styled.div`
  max-height: min(70vh, 900px);
  overflow: auto;
  border-radius: 8px;
`;

const Stage = styled.div`
  position: relative;
  width: max-content;
  overflow: hidden;
  user-select: none;
`;

const EmptyStage = styled.div`
  display: grid;
  place-items: center;
  width: 320px;
  max-width: 100%;
  height: 426px;
`;

/**
 * Превью на примере фото — как в приложении: фото 1:1 и логотип там, где его положит бэкенд
 * (та же раскладка toLogoPlacement). Пример только для превью — никуда не отправляется.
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
            ? `Пример: ${size.width}×${size.height} px (превью 1:1)`
            : 'Пример не загружен'}
      </Typography.Text>

      <StageWrap style={{ background: token.colorFillTertiary, maxWidth: '100%' }}>
        {sample && !failed ? (
          <Stage aria-label="Превью на примере фото">
            <img
              src={sample.url}
              alt="Пример фото"
              draggable={false}
              style={{ display: 'block', maxWidth: 'none' }}
              onLoad={(event) =>
                setSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              onError={() => setFailed(true)}
            />
            {placement ? (
              <img
                src={LOGO_URL}
                alt="Логотип"
                draggable={false}
                style={{
                  position: 'absolute',
                  top: placement.top,
                  left: placement.left,
                  width: placement.width,
                  height: placement.height,
                  maxWidth: 'none',
                }}
              />
            ) : null}
          </Stage>
        ) : (
          <EmptyStage>
            <Typography.Text type="secondary">Загрузите пример фото</Typography.Text>
          </EmptyStage>
        )}
      </StageWrap>
      <Typography.Text type="secondary">
        {placement && size
          ? `Авто: ${placement.width}×${placement.height}px, сверху ${placement.top}px, ` +
            `лого слева ${placement.pillLeft}px (от высоты ${size.height}px)`
          : 'Загрузите пример фото.'}
      </Typography.Text>
    </Flex>
  );
};
