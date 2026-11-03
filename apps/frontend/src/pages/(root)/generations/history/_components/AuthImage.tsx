import { Flex, Image, Spin, theme, Typography } from 'antd';
import type { CSSProperties } from 'react';
import { useBlobUrl } from '~/hooks/useBlobUrl';
import { getFileBlob } from '../../_api';

interface AuthImageProps {
  /** Путь API файла: фото набора, изображение формы или результат. */
  path: string;
  alt: string;
  height: number;
  /** Что сказать, если файла уже нет: набор или генерацию удалили. */
  missingText?: string;
}

/**
 * Картинка из API: файл приходит fetch'ем с access-токеном, клик открывает её на весь экран.
 * Пропавший файл — подпись вместо картинки, без всплывающей ошибки: в истории это обычное дело.
 */
export const AuthImage = ({ path, alt, height, missingText = 'Файла уже нет' }: AuthImageProps) => {
  const { token } = theme.useToken();
  const { url, failed } = useBlobUrl(path, (signal) =>
    getFileBlob(path, signal, { skipErrorToast: true }),
  );

  const stageStyle: CSSProperties = {
    height,
    width: '100%',
    overflow: 'hidden',
    background: token.colorFillQuaternary,
    borderRadius: token.borderRadiusLG,
  };

  return (
    <Flex align="center" justify="center" style={stageStyle}>
      {url ? (
        <Image
          src={url}
          alt={alt}
          styles={{
            root: { maxWidth: '100%', maxHeight: '100%' },
            image: { maxWidth: '100%', maxHeight: height, objectFit: 'contain' },
          }}
        />
      ) : failed ? (
        <Typography.Text type="secondary" style={{ padding: 8, textAlign: 'center' }}>
          {missingText}
        </Typography.Text>
      ) : (
        <Spin />
      )}
    </Flex>
  );
};
