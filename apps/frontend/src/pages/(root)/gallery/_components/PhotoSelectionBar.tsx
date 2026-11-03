import CopyOutlined from '@ant-design/icons/es/icons/CopyOutlined';
import { useRequest } from 'ahooks';
import { Alert, Button, Flex, Form, Input, Modal, Typography } from 'antd';
import { PHOTO_SET_NAME_MAX_LENGTH } from 'constants/gallery';
import { useState } from 'react';
import type { PhotoType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { SET_NAME_RULES } from '../_constants';

interface PhotoSelectionBarProps {
  sourceName: string;
  totalPhotos: number;
  selected: PhotoType[];
  /** Сколько ещё влезает в хранилище: копии занимают место наравне с исходниками. */
  freeBytes: number;
  /** Идёт загрузка или копирование, или хранилище не настроено — новый набор не начать. */
  disabled: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onCreateSet: (name: string) => Promise<void>;
}

interface FormValuesType {
  name: string;
}

const toDefaultName = (sourceName: string) =>
  `${sourceName} отбор`.slice(0, PHOTO_SET_NAME_MAX_LENGTH).trim();

/**
 * Отбор фото набора и новый набор из отобранных — компактная копия: файлы копируются
 * в его собственную папку на сервере, исходный набор не меняется. Отбирают флажком у фото или пробелом.
 */
export const PhotoSelectionBar = ({
  sourceName,
  totalPhotos,
  selected,
  freeBytes,
  disabled,
  onSelectAll,
  onClear,
  onCreateSet,
}: PhotoSelectionBarProps) => {
  const [open, setOpen] = useState(false);
  const selectedBytes = selected.reduce((sum, { size }) => sum + size, 0);
  const fits = selectedBytes <= freeBytes;

  const { run: create, loading: creating } = useRequest(
    async ({ name }: FormValuesType) => {
      await onCreateSet(name.trim());
      setOpen(false);
    },
    // текст ошибки (название занято) уже показан глобальным toast из apiInstance; окно остаётся открытым
    { manual: true, onError: () => undefined },
  );

  return (
    <>
      <Flex wrap gap="small" align="center">
        <Typography.Text type="secondary" style={{ flex: 1, minWidth: 200 }}>
          {selected.length > 0
            ? `Отобрано ${selected.length} из ${totalPhotos} фото · ${formatBytes(selectedBytes)}`
            : 'Отметьте нужные фото флажком или пробелом — из них соберётся новый набор'}
        </Typography.Text>
        <Button disabled={selected.length === totalPhotos} onClick={onSelectAll}>
          Отобрать все
        </Button>
        {selected.length > 0 ? <Button onClick={onClear}>Снять отбор</Button> : null}
        <Button
          type="primary"
          icon={<CopyOutlined />}
          disabled={selected.length === 0 || disabled}
          onClick={() => setOpen(true)}
        >
          Новый набор из отобранных
        </Button>
      </Flex>

      <Modal
        title="Новый набор из отобранных фото"
        open={open}
        okText="Создать"
        cancelText="Отмена"
        okButtonProps={{ htmlType: 'submit', form: 'photo-selection-set', disabled: !fits }}
        confirmLoading={creating}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Typography.Paragraph>
          {selected.length} фото, {formatBytes(selectedBytes)}. Копии лягут в собственную папку
          нового набора, «{sourceName}» не изменится.
        </Typography.Paragraph>
        {fits ? null : (
          <Alert
            type="error"
            showIcon
            title="Не хватает места"
            description={`Копии займут ${formatBytes(selectedBytes)}, а свободно ${formatBytes(Math.max(freeBytes, 0))}`}
            style={{ marginBottom: 16 }}
          />
        )}
        <Form<FormValuesType>
          id="photo-selection-set"
          name="photo-selection-set"
          layout="vertical"
          requiredMark={false}
          disabled={creating}
          initialValues={{ name: toDefaultName(sourceName) }}
          onFinish={create}
        >
          <Form.Item
            name="name"
            label="Название набора"
            rules={SET_NAME_RULES}
            extra="Оно же имя папки набора на сервере"
          >
            <Input maxLength={PHOTO_SET_NAME_MAX_LENGTH} autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};
