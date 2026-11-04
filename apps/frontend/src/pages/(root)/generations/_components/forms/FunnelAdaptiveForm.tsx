import { useRequest } from 'ahooks';
import { Form, Input, Typography } from 'antd';
import type { PhotoSetType } from 'types/gallery';
import type { FunnelAdaptiveGenerationType, GenerationJobType } from 'types/generations';
import { startFunnelAdaptive } from '../../_api';
import { photoSetRules, promptRules } from '../../_constants';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { StartButton } from './StartButton';

interface FunnelAdaptiveFormProps {
  workflow: 'nbp-funnel-adaptive' | 'gpt-funnel-adaptive';
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Адаптив воронки: каждое фото набора 1 с каждым фото набора 2. */
export const FunnelAdaptiveForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  disabled,
  onStarted,
}: FunnelAdaptiveFormProps) => {
  const { run, loading } = useRequest(
    (values: FunnelAdaptiveGenerationType) => startFunnelAdaptive(workflow, values),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onSuccess: onStarted, onError: () => undefined },
  );

  return (
    <Form<FunnelAdaptiveGenerationType>
      name={workflow}
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      onFinish={run}
    >
      <Typography.Paragraph type="secondary">
        Каждое фото набора 1 проходит в паре с каждым фото набора 2, промпт у всех пар один и тот
        же. На каждую пару — одна картинка.
      </Typography.Paragraph>
      <Form.Item name="firstSetId" label="Набор 1" rules={photoSetRules('Выберите первый набор')}>
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item name="secondSetId" label="Набор 2" rules={photoSetRules('Выберите второй набор')}>
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item name="prompt" label="Промпт" rules={promptRules('Введите промпт')}>
        <Input.TextArea autoSize={{ minRows: 3, maxRows: 12 }} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
