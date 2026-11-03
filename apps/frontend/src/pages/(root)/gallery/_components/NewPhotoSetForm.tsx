import CloudUploadOutlined from '@ant-design/icons/es/icons/CloudUploadOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input } from 'antd';
import { PHOTO_SET_NAME_MAX_LENGTH } from 'constants/gallery';
import { folderRules, SET_NAME_RULES } from '../_constants';
import type { FolderSelectionType } from '../_helpers/folderSelection';
import { FolderField } from './FolderField';

interface FormValuesType {
  folder: FolderSelectionType;
  name: string;
}

interface NewPhotoSetFormProps {
  /** Сколько ещё влезает в хранилище. */
  freeBytes: number;
  /** Идёт загрузка или хранилище не настроено — новую не начать. */
  disabled: boolean;
  onSubmit: (name: string, files: File[]) => Promise<void>;
}

export const NewPhotoSetForm = ({ freeBytes, disabled, onSubmit }: NewPhotoSetFormProps) => {
  const [form] = Form.useForm<FormValuesType>();

  const { run, loading } = useRequest(
    async ({ name, folder }: FormValuesType) => {
      await onSubmit(name.trim(), folder.files);
      form.resetFields();
    },
    // текст ошибки уже показан глобальным toast из apiInstance; форма остаётся заполненной
    { manual: true, onError: () => undefined },
  );

  // название по умолчанию — имя папки, если своё ещё не ввели
  const handleValuesChange = (changed: Partial<FormValuesType>) => {
    const folderName = changed.folder?.folderName;
    if (!folderName || form.getFieldValue('name')) return;

    form.setFieldValue('name', folderName);
    void form.validateFields(['name']).catch(() => undefined);
  };

  return (
    <Form<FormValuesType>
      form={form}
      name="new-photo-set"
      layout="vertical"
      requiredMark={false}
      disabled={disabled || loading}
      onValuesChange={handleValuesChange}
      onFinish={run}
    >
      <Form.Item name="folder" label="Папка с фото" rules={folderRules(freeBytes)}>
        <FolderField />
      </Form.Item>

      <Form.Item
        name="name"
        label="Название набора"
        rules={SET_NAME_RULES}
        extra="Оно же имя папки набора на сервере. Буквы, цифры, пробел, дефис и подчёркивание"
      >
        <Input
          maxLength={PHOTO_SET_NAME_MAX_LENGTH}
          autoComplete="off"
          placeholder="Например: Осень 2026"
        />
      </Form.Item>

      <Button
        type="primary"
        htmlType="submit"
        icon={<CloudUploadOutlined />}
        loading={loading}
        block
      >
        Загрузить
      </Button>
    </Form>
  );
};
