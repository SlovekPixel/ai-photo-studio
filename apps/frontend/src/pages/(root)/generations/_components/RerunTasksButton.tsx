import RedoOutlined from '@ant-design/icons/es/icons/RedoOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input, Modal, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { promptRules } from '../_constants';

interface RerunTasksButtonProps {
  /** Сколько задач выбрано. */
  count: number;
  /** Промпт, с которым задачи выполнялись: с него начинается правка. */
  prompt: string;
  disabled: boolean;
  /** Почему перезапустить нельзя — в подсказке у неактивной кнопки. */
  disabledReason?: string | null;
  label?: string;
  onRerun: (prompt: string) => Promise<void>;
}

interface FormValuesType {
  prompt: string;
}

/**
 * Перезапуск выбранных задач с другим промптом — одной генерацией. Модель, изображения и настройки —
 * те же, менять можно только промпт. Результаты лягут в папку этой генерации рядом с прежними.
 */
export const RerunTasksButton = ({
  count,
  prompt,
  disabled,
  disabledReason,
  label = 'Перезапустить с новым промптом',
  onRerun,
}: RerunTasksButtonProps) => {
  const [open, setOpen] = useState(false);

  const { run: rerun, loading } = useRequest(
    async (values: FormValuesType) => {
      await onRerun(values.prompt.trim());
      setOpen(false);
    },
    // текст ошибки (уже есть генерация в работе, фото удалили) показан глобальным toast; окно остаётся открытым
    { manual: true, onError: () => undefined },
  );

  return (
    <>
      {/* главное действие над выбранными — выделено; у неактивной подсказку держит обёртка */}
      <Tooltip title={disabled ? disabledReason : undefined}>
        <span>
          <Button
            type="primary"
            icon={<RedoOutlined />}
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            {label}
          </Button>
        </span>
      </Tooltip>

      <Modal
        title={label}
        open={open}
        okText="Перезапустить"
        cancelText="Отмена"
        okButtonProps={{ htmlType: 'submit', form: 'rerun-tasks' }}
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        destroyOnHidden
        width={640}
      >
        <Typography.Paragraph type="secondary">Выбрано задач: {count}</Typography.Paragraph>
        <Form<FormValuesType>
          id="rerun-tasks"
          name="rerun-tasks"
          layout="vertical"
          requiredMark={false}
          disabled={loading}
          initialValues={{ prompt }}
          onFinish={rerun}
        >
          <Form.Item name="prompt" label="Промпт" rules={promptRules('Введите промпт')}>
            <Input.TextArea autoSize={{ minRows: 4, maxRows: 14 }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};
