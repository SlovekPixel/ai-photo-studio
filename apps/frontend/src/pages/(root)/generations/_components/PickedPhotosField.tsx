import { Form, Tag } from 'antd';

interface PickedPhotosTagProps {
  value?: string[];
  onChange?: (photoIds: string[] | undefined) => void;
  disabled?: boolean;
  mixed?: boolean;
}

const PickedPhotosTag = ({ value, onChange, disabled, mixed }: PickedPhotosTagProps) =>
  value?.length ? (
    <Tag
      color="processing"
      closable={disabled ? false : { 'aria-label': mixed ? 'Убрать подборку' : 'Взять весь набор' }}
      onClose={() => onChange?.(undefined)}
      style={{ marginTop: 8 }}
    >
      {mixed ? 'Фото из разных папок' : 'Отобрано фото'}: {value.length}
    </Tag>
  ) : null;

/**
 * Отобранные в галерее фото набора — под полем набора: генерация возьмёт только их,
 * крестик — снова весь набор.
 */
export const PickedPhotosField = ({ name, mixed }: { name: string; mixed?: boolean }) => (
  <Form.Item name={name} noStyle>
    <PickedPhotosTag mixed={mixed} />
  </Form.Item>
);
