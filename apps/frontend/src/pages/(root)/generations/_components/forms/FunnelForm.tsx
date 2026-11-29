import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
import { PROMPTS_SEPARATOR } from 'constants/generations';
import type { GenerationJobType } from 'types/generations';
import { type FunnelFormValuesType, startFunnel } from '../../_api';
import { imageRules, promptRules } from '../../_constants';
import { ImageField } from '../ImageField';
import { WorkflowModelField } from '../WorkflowModel';
import type { DraftFormProps } from '../WorkflowForm';
import { StartButton } from './StartButton';

interface FunnelFormProps extends DraftFormProps {
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Как бэкенд: промпты — куски между пустыми строками. */
const countPrompts = (text: string | undefined) =>
  (text ?? '').split(PROMPTS_SEPARATOR).filter((part) => part.trim()).length;

/** Воронка: одно-два изображения и несколько промптов — по картинке на промпт. */
export const FunnelForm = ({
  initialValues,
  onDraftChange,
  disabled,
  onStarted,
}: FunnelFormProps) => {
  const [form] = Form.useForm<FunnelFormValuesType>();
  const promptsCount = countPrompts(Form.useWatch('prompts', form));

  const { run, loading } = useRequest(startFunnel, {
    manual: true,
    onSuccess: onStarted,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Form<FunnelFormValuesType>
      form={form}
      name="nbp-funnel"
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      initialValues={initialValues}
      onValuesChange={() => onDraftChange(form.getFieldsValue(true))}
      onFinish={run}
    >
      <WorkflowModelField workflow={'nbp-funnel'} />
      <Form.Item
        name="image1"
        label="Изображение 1"
        rules={imageRules('Загрузите первое изображение')}
      >
        <ImageField />
      </Form.Item>
      <Form.Item name="image2" label="Изображение 2 (необязательно)" rules={imageRules()}>
        <ImageField />
      </Form.Item>
      <Form.Item
        name="prompts"
        label="Промпты"
        rules={promptRules('Введите промпты, разделённые пустой строкой')}
        extra={`Несколько промптов разделяйте пустой строкой. Промптов: ${promptsCount}`}
      >
        <Input.TextArea allowClear autoSize={{ minRows: 5, maxRows: 16 }} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
