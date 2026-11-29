import LeftOutlined from '@ant-design/icons/es/icons/LeftOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import { useRequest } from 'ahooks';
import { Button, Flex, Slider, Typography } from 'antd';
import { SVG_LOGO_MIN_HEIGHT, type SvgPlacementType } from 'constants/logo-overlay';
import { type ChangeEvent, useRef, useState } from 'react';
import type { RejectedPhotoType } from 'types/gallery';
import { useBlobUrl } from '~/hooks/useBlobUrl';
import type { SvgRunInputType } from '../_api';
import {
  describeLogoSelection,
  logoSelectionError,
  toLogoSelection,
} from '../_helpers/logoSelection';
import { prepareSvgLogo, type PreparedSvgLogoType } from '../_helpers/prepareSvgLogo';
import { PhotoPicker } from '~/components/photos/PhotoPicker';
import { type ImageSizeType, SvgPhotoPreview } from './SvgPhotoPreview';

export interface SvgLogoFormProps {
  generating: boolean;
  onGenerate: (
    files: File[],
    skipped: RejectedPhotoType[],
    svg: SvgRunInputType,
  ) => Promise<boolean>;
}

export const SvgLogoForm = ({ generating, onGenerate }: SvgLogoFormProps) => {
  const svgInput = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<PreparedSvgLogoType | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [selection, setSelection] = useState<ReturnType<typeof toLogoSelection> | null>(null);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState<SvgPlacementType | null>(null);
  const [reference, setReference] = useState<ImageSizeType | null>(null);
  const [photoState, setPhotoState] = useState<{ url: string; size: ImageSizeType | null } | null>(
    null,
  );

  const prepare = useRequest(prepareSvgLogo, {
    manual: true,
    onSuccess: setLogo,
    onError: (error) => setLogoError(error.message || 'Не удалось прочитать SVG'),
  });
  const photo = selection?.files[index];
  const { url: photoUrl } = useBlobUrl(
    photo ? `${selectionVersion}:${index}` : null,
    async () => photo!,
  );
  const { url: overlayUrl } = useBlobUrl(logo?.raster, async () => logo!.raster);

  const currentPhoto = photoState?.url === photoUrl ? photoState : null;
  const size = currentPhoto?.size ?? null;
  const failed = currentPhoto != null && currentPhoto.size === null;
  const selectionError = selection ? logoSelectionError(selection) : null;
  const placement =
    logo && reference
      ? (position ?? {
          height: Math.max(
            SVG_LOGO_MIN_HEIGHT,
            Math.min(0.35, Math.round((logo.naturalHeight / reference.height) * 100) / 100),
          ),
          x: 0.9,
          y: 0.1,
        })
      : null;

  const chooseSvg = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const file = currentTarget.files?.[0];
    currentTarget.value = '';
    if (!file) return;

    setLogo(null);
    setLogoError(null);
    setPosition(null);
    prepare.run(file);
  };

  const choosePhotos = (files: File[]) => {
    setSelection(toLogoSelection(files));
    setSelectionVersion((version) => version + 1);
    setIndex(0);
    setReference(null);
    setPosition(null);
  };

  const handleGenerate = async () => {
    if (generating || selectionError || !logo || !placement || !selection?.files.length) return;

    const completed = await onGenerate(selection.files, selection.skipped, {
      raster: logo.raster,
      placement,
    });
    if (completed) {
      setSelection(null);
      setIndex(0);
      setReference(null);
      setPosition(null);
    }
  };

  return (
    <Flex vertical gap="middle" align="start">
      <Flex gap="small" align="center" wrap>
        <input
          ref={svgInput}
          type="file"
          accept=".svg,image/svg+xml"
          aria-label="Файл SVG"
          hidden
          disabled={generating}
          onChange={chooseSvg}
        />
        <Button
          icon={<UploadOutlined aria-hidden />}
          onClick={() => svgInput.current?.click()}
          disabled={generating}
          loading={prepare.loading}
        >
          Выбрать SVG
        </Button>
        {logo ? <Typography.Text>{logo.name}</Typography.Text> : null}
        {logoError ? (
          <Typography.Text type="danger" role="alert">
            {logoError}
          </Typography.Text>
        ) : null}
      </Flex>
      <Flex vertical gap="small" align="start">
        <PhotoPicker disabled={generating} onChange={choosePhotos} />
        <Typography.Text type={selectionError ? 'danger' : 'secondary'}>
          {selection ? (selectionError ?? describeLogoSelection(selection)) : 'Фото не выбраны'}
        </Typography.Text>
      </Flex>
      {photo && selection ? (
        <Flex vertical gap="small" align="start" style={{ alignSelf: 'stretch' }}>
          <Flex gap="small" align="center" wrap>
            <Button
              aria-label="Предыдущее фото"
              icon={<LeftOutlined aria-hidden />}
              disabled={index === 0}
              onClick={() => setIndex((current) => current - 1)}
            />
            <Button
              aria-label="Следующее фото"
              icon={<RightOutlined aria-hidden />}
              disabled={index + 1 >= selection.files.length}
              onClick={() => setIndex((current) => current + 1)}
            />
            <Typography.Text aria-live="polite">
              {index + 1} из {selection.files.length} · {photo.name}
            </Typography.Text>
          </Flex>
          {photoUrl && !failed ? (
            <SvgPhotoPreview
              key={photoUrl}
              photoUrl={photoUrl}
              photoName={photo.name}
              photoSize={size}
              overlayUrl={overlayUrl}
              aspectRatio={logo?.aspectRatio}
              placement={placement}
              disabled={generating}
              onLoad={(dimensions) => {
                setPhotoState({ url: photoUrl, size: dimensions });
                setReference((first) => first ?? dimensions);
              }}
              onError={() => setPhotoState({ url: photoUrl, size: null })}
              onPlacementChange={setPosition}
            />
          ) : null}
          {failed ? (
            <Typography.Text type="danger">Не удалось открыть это фото</Typography.Text>
          ) : null}
          {placement ? (
            <>
              <Typography.Text type="secondary">
                Перетащите SVG по фото или перемещайте его стрелками на клавиатуре.
              </Typography.Text>
              <Flex align="center" gap="small" style={{ width: '100%', maxWidth: 480 }}>
                <Typography.Text>Размер SVG</Typography.Text>
                <Slider
                  ariaLabelForHandle="Размер SVG"
                  min={SVG_LOGO_MIN_HEIGHT * 100}
                  max={100}
                  value={Math.round(placement.height * 100)}
                  disabled={generating}
                  onChange={(height) => setPosition({ ...placement, height: height / 100 })}
                  tooltip={{ formatter: (height) => `${height}%` }}
                  style={{ flex: 1 }}
                />
                <Typography.Text>{Math.round(placement.height * 100)}%</Typography.Text>
              </Flex>
            </>
          ) : null}
        </Flex>
      ) : null}
      <Button
        type="primary"
        icon={<ThunderboltOutlined aria-hidden />}
        disabled={generating || Boolean(selectionError) || !placement || !selection?.files.length}
        onClick={() => void handleGenerate()}
      >
        Сгенерировать
      </Button>
    </Flex>
  );
};
