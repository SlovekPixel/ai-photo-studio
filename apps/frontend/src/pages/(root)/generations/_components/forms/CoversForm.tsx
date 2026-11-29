import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
import type { CoversWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import { type CoversFormValuesType, startCovers } from '../../_api';
import { imageRules, promptRules } from '../../_constants';
import { resetPickedPhotos } from '../../_helpers/draftValues';
import { GenerationPhotoSetField } from '../GenerationPhotoSetField';
import { ImageField } from '../ImageField';
import { WorkflowModelField } from '../WorkflowModel';
import type { DraftFormProps } from '../WorkflowForm';
import { StartButton } from './StartButton';

interface CoversFormProps extends DraftFormProps {
  workflow: CoversWorkflowName;
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Обложки: базовое изображение с каждым фото набора — или только с отобранными в галерее. */
export const CoversForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  initialValues,
  onDraftChange,
  disabled,
  onStarted,
}: CoversFormProps) => {
  const [form] = Form.useForm<CoversFormValuesType>();
  const { run, loading } = useRequest(
    (values: CoversFormValuesType) => startCovers(workflow, values),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onSuccess: onStarted, onError: () => undefined },
  );

  return (
    <Form<CoversFormValuesType>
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
      <Form.Item
        name="baseImage"
        label="Базовое изображение"
        rules={imageRules('Загрузите базовое изображение')}
      >
        <ImageField />
      </Form.Item>
      <GenerationPhotoSetField
        name="setId"
        label="Набор с фотографиями"
        requiredMessage="Выберите набор с фотографиями"
        sets={photoSets}
        loading={photoSetsLoading}
        destination
      />
      <Form.Item name="prompt" label="Промпт" rules={promptRules('Введите промпт')}>
        <Input.TextArea allowClear autoSize={{ minRows: 3, maxRows: 12 }} />
      </Form.Item>
      <StartButton loading={loading}>Сгенерировать</StartButton>
    </Form>
  );
};
