import { useRequest } from 'ahooks';
import { Form, Input, Typography } from 'antd';
import type { FunnelAdaptiveWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { FunnelAdaptiveGenerationType, GenerationJobType } from 'types/generations';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { startFunnelAdaptive } from '../../_api';
import { photoSetRules, promptRules } from '../../_constants';
import { draftValues, resetPickedPhotos } from '../../_helpers/draftValues';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { PickedPhotosField } from '../PickedPhotosField';
import { WorkflowModelField } from '../WorkflowModel';
import { StartButton } from './StartButton';

interface FunnelAdaptiveFormProps {
  workflow: FunnelAdaptiveWorkflowName;
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  /** Фото, отправленные из галереи. */
  draft: GenerationDraftType | null;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Адаптив воронки: каждое фото набора 1 с каждым фото набора 2 — или только с отобранными. */
export const FunnelAdaptiveForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  draft,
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
      initialValues={draftValues(draft)}
      onValuesChange={(changed) => resetPickedPhotos(form, changed)}
      onFinish={run}
    >
      <WorkflowModelField workflow={workflow} />
      <Typography.Paragraph type="secondary">
        Каждое фото набора 1 проходит в паре с каждым фото набора 2, промпт у всех пар один и тот
        же. На каждую пару — одна картинка.
      </Typography.Paragraph>
      <Form.Item
        name="firstSetId"
        label="Набор 1"
        rules={photoSetRules('Выберите первый набор')}
        extra={<PickedPhotosField name="firstPhotoIds" />}
      >
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item
        name="secondSetId"
        label="Набор 2"
        rules={photoSetRules('Выберите второй набор')}
        extra={<PickedPhotosField name="secondPhotoIds" />}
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
