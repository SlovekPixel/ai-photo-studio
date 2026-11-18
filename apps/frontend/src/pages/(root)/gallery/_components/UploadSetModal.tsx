import { useRequest } from 'ahooks';
import { Form, Input, Modal, Typography } from 'antd';
import { PHOTO_SET_NAME_MAX_LENGTH } from 'constants/gallery';
import { folderRules, SET_NAME_RULES } from '../_constants';
import type { FolderSelectionType } from '../_helpers/folderSelection';
import { FolderField } from './FolderField';

interface UploadSetModalProps {
  open: boolean;
  /** Артикул — в фото товара, папка — в контенте WB. */
  kind: 'article' | 'folder';
  /** Куда ляжет набор: «Исходные фото товара / Джинсы» — к пути добавляется введённое название. */
  path: string[];
  freeBytes: number;
  onClose: () => void;
  /** Создаёт набор и начинает загрузку; ошибка (название занято) — исключением: окно остаётся открытым. */
  onSubmit: (name: string, files: File[]) => Promise<void>;
}

interface FormValuesType {
  folder: FolderSelectionType;
  name: string;
}

const WORDING = {
  article: { title: 'Новый артикул', label: 'Наименование артикула', placeholder: 'PK-010' },
  folder: { title: 'Новая папка', label: 'Название', placeholder: 'Лето 2026' },
} as const;

/** Папка с компьютера — новым набором в выбранной папке галереи; название по умолчанию — имя папки. */
export const UploadSetModal = ({
  open,
  kind,
  path,
  freeBytes,
  onClose,
  onSubmit,
}: UploadSetModalProps) => {
  const [form] = Form.useForm<FormValuesType>();
  const words = WORDING[kind];
  const name = Form.useWatch('name', form)?.trim();

  const { run, loading } = useRequest(
    async ({ name, folder }: FormValuesType) => {
      await onSubmit(name.trim(), folder.files);
      onClose();
    },
    // текст ошибки уже показан глобальным toast из apiInstance; окно остаётся заполненным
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
    <Modal
      title={words.title}
      open={open}
      okText="Загрузить"
      cancelText="Отмена"
      okButtonProps={{ htmlType: 'submit', form: 'upload-set' }}
      confirmLoading={loading}
      onCancel={onClose}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        {[...path, name].filter(Boolean).join(' / ')}
      </Typography.Paragraph>
      <Form<FormValuesType>
        form={form}
        id="upload-set"
        name="upload-set"
        layout="vertical"
        requiredMark={false}
        disabled={loading}
        onValuesChange={handleValuesChange}
        onFinish={run}
      >
        <Form.Item name="folder" label="Папка с фото" rules={folderRules(freeBytes)}>
          <FolderField />
        </Form.Item>
        <Form.Item name="name" label={words.label} rules={SET_NAME_RULES}>
          <Input
            maxLength={PHOTO_SET_NAME_MAX_LENGTH}
            autoComplete="off"
            placeholder={words.placeholder}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
