import { Form, Tag } from 'antd';

interface PickedPhotosTagProps {
  value?: string[];
  onChange?: (photoIds: string[] | undefined) => void;
  disabled?: boolean;
}

const PickedPhotosTag = ({ value, onChange, disabled }: PickedPhotosTagProps) =>
  value?.length ? (
    <Tag
      color="processing"
      closable={disabled ? false : { 'aria-label': 'Взять весь набор' }}
      onClose={() => onChange?.(undefined)}
      style={{ marginTop: 8 }}
    >
      Отобрано фото: {value.length}
    </Tag>
  ) : null;

/**
 * Отобранные в галерее фото набора — под полем набора: генерация возьмёт только их,
 * крестик — снова весь набор.
 */
export const PickedPhotosField = ({ name }: { name: string }) => (
  <Form.Item name={name} noStyle>
    <PickedPhotosTag />
  </Form.Item>
);
