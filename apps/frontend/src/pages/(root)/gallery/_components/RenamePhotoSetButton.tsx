import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input, Modal, Typography } from 'antd';
import { PHOTO_SET_NAME_MAX_LENGTH } from 'constants/gallery';
import { useState } from 'react';
import type { PhotoSetType } from 'types/gallery';
import { SET_NAME_RULES } from '../_constants';

interface RenamePhotoSetButtonProps {
  set: PhotoSetType;
  onRename: (set: PhotoSetType, name: string) => Promise<void>;
}

interface FormValuesType {
  name: string;
}

/** Новое название набора — автором или администратором. Файлы и генерации набора не трогаются. */
export const RenamePhotoSetButton = ({ set, onRename }: RenamePhotoSetButtonProps) => {
  const [open, setOpen] = useState(false);

  const { run: rename, loading } = useRequest(
    async ({ name }: FormValuesType) => {
      const trimmed = name.trim();
      if (trimmed !== set.name) await onRename(set, trimmed);
      setOpen(false);
    },
    // текст ошибки (название занято) уже показан глобальным toast из apiInstance; окно остаётся открытым
    { manual: true, onError: () => undefined },
  );

  return (
    <>
      <Button icon={<EditOutlined />} onClick={() => setOpen(true)}>
        Переименовать
      </Button>

      <Modal
        title={`Переименовать набор «${set.name}»`}
        open={open}
        okText="Сохранить"
        cancelText="Отмена"
        okButtonProps={{ htmlType: 'submit', form: 'rename-photo-set' }}
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">
          Фото и результаты генераций останутся на месте. В истории генераций набор останется под
          прежним названием.
        </Typography.Paragraph>
        <Form<FormValuesType>
          id="rename-photo-set"
          name="rename-photo-set"
          layout="vertical"
          requiredMark={false}
          disabled={loading}
          initialValues={{ name: set.name }}
          onFinish={rename}
        >
          <Form.Item
            name="name"
            label="Новое название"
            rules={SET_NAME_RULES}
            extra="Буквы, цифры, пробел, дефис и подчёркивание"
          >
            <Input maxLength={PHOTO_SET_NAME_MAX_LENGTH} autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};
