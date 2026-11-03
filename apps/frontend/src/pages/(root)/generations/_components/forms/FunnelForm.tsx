import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
import { PROMPTS_SEPARATOR } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { FunnelGenerationType, GenerationJobType } from 'types/generations';
import { startFunnel } from '../../_api';
import { imageRules, photoSetRules, promptRules } from '../../_constants';
import { ImageField } from '../ImageField';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { StartButton } from './StartButton';

type FunnelFormValues = FunnelGenerationType & { image1: File; image2?: File };

interface FunnelFormProps {
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Как бэкенд: промпты — куски между пустыми строками. */
const countPrompts = (text: string | undefined) =>
  (text ?? '').split(PROMPTS_SEPARATOR).filter((part) => part.trim()).length;

/** Воронка: одно-два изображения и несколько промптов — по картинке на промпт. */
export const FunnelForm = ({
  photoSets,
  photoSetsLoading,
  disabled,
  onStarted,
}: FunnelFormProps) => {
  const [form] = Form.useForm<FunnelFormValues>();
  const promptsCount = countPrompts(Form.useWatch('prompts', form));

  const { run, loading } = useRequest(startFunnel, {
    manual: true,
    onSuccess: onStarted,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Form<FunnelFormValues>
      form={form}
      name="nbp-funnel"
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      onFinish={run}
    >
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
        <Input.TextArea autoSize={{ minRows: 5, maxRows: 16 }} />
      </Form.Item>
      <Form.Item
        name="setId"
        label="Набор для результатов"
        rules={photoSetRules('Выберите набор для результатов')}
        extra="Результаты — в results/ этого набора: funnel_00001_.png, funnel_00002_.png…"
      >
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
