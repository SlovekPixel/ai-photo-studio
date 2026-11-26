import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
import type { CoversWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { type CoversFormValuesType, startCovers } from '../../_api';
import { imageRules, photoSetRules, promptRules } from '../../_constants';
import { draftValues, resetPickedPhotos } from '../../_helpers/draftValues';
import { ImageField } from '../ImageField';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { PickedPhotosField } from '../PickedPhotosField';
import { WorkflowModelField } from '../WorkflowModel';
import { StartButton } from './StartButton';

interface CoversFormProps {
  workflow: CoversWorkflowName;
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  /** Фото, отправленные из галереи. */
  draft: GenerationDraftType | null;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Обложки: базовое изображение с каждым фото набора — или только с отобранными в галерее. */
export const CoversForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  draft,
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
      initialValues={draftValues(draft)}
      onValuesChange={(changed) => resetPickedPhotos(form, changed)}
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
      <Form.Item
        name="setId"
        label="Набор с фотографиями"
        rules={photoSetRules('Выберите набор с фотографиями')}
        extra={<PickedPhotosField name="photoIds" />}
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
