import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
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

/** Где оказываются результаты: так устроены шаблоны Python-версии. */
const RESULTS_HINT: Record<
  FunnelAdaptiveFormProps['workflow'],
  { first?: string; second?: string }
> = {
  'nbp-funnel-adaptive': {
    second: 'Результаты — в results/ этого набора, в подпапках по именам фото набора 1',
  },
  'gpt-funnel-adaptive': {
    first: 'Результаты — в results/ этого набора, в подпапках по именам его фото',
  },
};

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
      <Form.Item
        name="firstSetId"
        label="Набор 1"
        rules={photoSetRules('Выберите первый набор')}
        extra={RESULTS_HINT[workflow].first}
      >
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item
        name="secondSetId"
        label="Набор 2"
        rules={photoSetRules('Выберите второй набор')}
        extra={RESULTS_HINT[workflow].second}
      >
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item name="prompt" label="Промпт" rules={promptRules('Введите промпт')}>
        <Input.TextArea autoSize={{ minRows: 3, maxRows: 12 }} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
