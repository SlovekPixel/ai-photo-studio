import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import InboxOutlined from '@ant-design/icons/es/icons/InboxOutlined';
import { Button, Flex, Image, Typography, Upload } from 'antd';
import { IMAGE_MAX_SIZE_MB } from 'constants/generations';
import { formatBytes } from '~/helpers/formatBytes';
import { IMAGE_ACCEPT } from '../_constants';
import { useImagePreview } from '../_hooks/useImagePreview';

const PREVIEW_SIZE = 96;

interface ImageFieldProps {
  /** id от Form.Item: подпись поля ведёт на input файла. */
  id?: string;
  value?: File;
  onChange?: (file: File | undefined) => void;
  disabled?: boolean;
}

/** Выбор одного изображения для формы: файл никуда не грузится, пока форму не отправили. */
export const ImageField = ({ id, value, onChange, disabled }: ImageFieldProps) => {
  const previewUrl = useImagePreview(value);

  if (value)
    return (
      <Flex gap="middle" align="center">
        {previewUrl ? (
          <Image
            src={previewUrl}
            alt={value.name}
            width={PREVIEW_SIZE}
            height={PREVIEW_SIZE}
            style={{ objectFit: 'cover', borderRadius: 8 }}
          />
        ) : null}
        <Flex vertical flex={1} style={{ minWidth: 0 }}>
          <Typography.Text ellipsis={{ tooltip: value.name }}>{value.name}</Typography.Text>
          <Typography.Text type="secondary">{formatBytes(value.size)}</Typography.Text>
        </Flex>
        <Button
          icon={<DeleteOutlined />}
          aria-label={`Убрать ${value.name}`}
          disabled={disabled}
          onClick={() => onChange?.(undefined)}
        />
      </Flex>
    );

  return (
    <Upload.Dragger
      id={id}
      accept={IMAGE_ACCEPT}
      showUploadList={false}
      disabled={disabled}
      beforeUpload={(file) => {
        onChange?.(file);
        // файл уходит вместе с формой, а не сразу
        return false;
      }}
    >
      <p className="ant-upload-drag-icon">
        <InboxOutlined />
      </p>
      <p className="ant-upload-text">Перетащите изображение или нажмите, чтобы выбрать</p>
      <p className="ant-upload-hint">PNG, JPEG или WebP до {IMAGE_MAX_SIZE_MB} МБ</p>
    </Upload.Dragger>
  );
};
