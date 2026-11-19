import RedoOutlined from '@ant-design/icons/es/icons/RedoOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input, Modal, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES, type GenerationWorkflowName } from 'constants/generations';
import { useState } from 'react';
import { promptRules } from '../../_constants';

interface RerunTaskButtonProps {
  workflow: GenerationWorkflowName;
  /** Номер задачи в генерации, с 1 — для подписи. */
  number: number;
  /** Промпт, с которым задача выполнялась: с него начинается правка. */
  prompt: string;
  onRerun: (prompt: string) => Promise<void>;
}

interface FormValuesType {
  prompt: string;
}

/**
 * Перезапуск одной задачи с другим промптом. Сценарий, модель, изображения и настройки — те же,
 * менять можно только промпт. Результат ляжет в папку этой генерации рядом с прежним.
 */
export const RerunTaskButton = ({ workflow, number, prompt, onRerun }: RerunTaskButtonProps) => {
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
      {/* главное действие над задачей — выделено */}
      <Button type="primary" icon={<RedoOutlined />} onClick={() => setOpen(true)}>
        Перезапустить с новым промптом
      </Button>

      <Modal
        title={`Перезапуск задачи ${number}`}
        open={open}
        okText="Перезапустить"
        cancelText="Отмена"
        okButtonProps={{ htmlType: 'submit', form: 'rerun-task' }}
        confirmLoading={loading}
        onCancel={() => setOpen(false)}
        destroyOnHidden
        width={640}
      >
        <Typography.Paragraph type="secondary">
          «{GENERATION_WORKFLOW_TITLES[workflow]}» ещё раз для этой задачи: та же модель, те же
          изображения и настройки — меняется только промпт. Результат ляжет в папку этой генерации
          рядом с прежним, прежний останется.
        </Typography.Paragraph>
        <Form<FormValuesType>
          id="rerun-task"
          name="rerun-task"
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
