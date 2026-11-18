import { useRequest } from 'ahooks';
import { Form, Input, Modal } from 'antd';
import { PHOTO_SET_NAME_MAX_LENGTH } from 'constants/gallery';
import { SET_NAME_RULES } from '../_constants';

interface NameModalProps {
  /** id формы — по нему кнопка окна отправляет форму. */
  formId: string;
  title: string;
  label: string;
  open: boolean;
  initialName?: string;
  okText?: string;
  onClose: () => void;
  /** Ошибка (название занято) — исключением: окно остаётся открытым. */
  onSubmit: (name: string) => Promise<void>;
}

interface FormValuesType {
  name: string;
}

/** Название папки галереи — подкатегории или набора: те же правила, что и у папки в бакете. */
export const NameModal = ({
  formId,
  title,
  label,
  open,
  initialName = '',
  okText = 'Сохранить',
  onClose,
  onSubmit,
}: NameModalProps) => {
  const { run, loading } = useRequest(
    async ({ name }: FormValuesType) => {
      const trimmed = name.trim();
      if (trimmed !== initialName) await onSubmit(trimmed);
      onClose();
    },
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  return (
    <Modal
      title={title}
      open={open}
      okText={okText}
      cancelText="Отмена"
      okButtonProps={{ htmlType: 'submit', form: formId }}
      confirmLoading={loading}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form<FormValuesType>
        id={formId}
        name={formId}
        layout="vertical"
        requiredMark={false}
        disabled={loading}
        initialValues={{ name: initialName }}
        onFinish={run}
      >
        <Form.Item name="name" label={label} rules={SET_NAME_RULES}>
          <Input maxLength={PHOTO_SET_NAME_MAX_LENGTH} autoComplete="off" />
        </Form.Item>
      </Form>
    </Modal>
  );
};
