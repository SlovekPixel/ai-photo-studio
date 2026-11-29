import { useRequest } from 'ahooks';
import { Form, Input, Typography } from 'antd';
import type { FunnelAdaptiveWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { FunnelAdaptiveGenerationType, GenerationJobType } from 'types/generations';
import { startFunnelAdaptive } from '../../_api';
import { promptRules } from '../../_constants';
import { resetPickedPhotos } from '../../_helpers/draftValues';
import { GenerationPhotoSetField } from '../GenerationPhotoSetField';
import { WorkflowModelField } from '../WorkflowModel';
import type { DraftFormProps } from '../WorkflowForm';
import { StartButton } from './StartButton';

interface FunnelAdaptiveFormProps extends DraftFormProps {
  workflow: FunnelAdaptiveWorkflowName;
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Адаптив воронки: каждое фото набора 1 с каждым фото набора 2 — или только с отобранными. */
export const FunnelAdaptiveForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  initialValues,
  onDraftChange,
  disabled,
  onStarted,
}: FunnelAdaptiveFormProps) => {
  const [form] = Form.useForm<FunnelAdaptiveGenerationType>();
  const { run, loading } = useRequest(
    (values: FunnelAdaptiveGenerationType) => startFunnelAdaptive(workflow, values),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onSuccess: onStarted, onError: () => undefined },
  );

  return (
    <Form<FunnelAdaptiveGenerationType>
      form={form}
      name={workflow}
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      initialValues={initialValues}
      onValuesChange={(changed) => {
        resetPickedPhotos(form, changed);
        onDraftChange(form.getFieldsValue(true));
      }}
      onFinish={run}
    >
      <WorkflowModelField workflow={workflow} />
      <Typography.Paragraph type="secondary">
        Каждое фото набора 1 проходит в паре с каждым фото набора 2, промпт у всех пар один и тот
        же. На каждую пару — одна картинка.
      </Typography.Paragraph>
      <GenerationPhotoSetField
        name="firstSetId"
        label="Набор 1"
        requiredMessage="Выберите первый набор"
        sets={photoSets}
        loading={photoSetsLoading}
        destination={workflow !== 'nbp-funnel-adaptive'}
      />
      <GenerationPhotoSetField
        name="secondSetId"
        label="Набор 2"
        requiredMessage="Выберите второй набор"
        sets={photoSets}
        loading={photoSetsLoading}
        destination={workflow === 'nbp-funnel-adaptive'}
      />
      <Form.Item name="prompt" label="Промпт" rules={promptRules('Введите промпт')}>
        <Input.TextArea allowClear autoSize={{ minRows: 3, maxRows: 12 }} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
