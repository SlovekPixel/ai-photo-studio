import { useRequest } from 'ahooks';
import { Form, Input } from 'antd';
import type { PhotoSetType } from 'types/gallery';
import type { CoversGenerationType, GenerationJobType } from 'types/generations';
import { startCovers } from '../../_api';
import { imageRules, photoSetRules, promptRules } from '../../_constants';
import { ImageField } from '../ImageField';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { StartButton } from './StartButton';

type CoversFormValues = CoversGenerationType & { baseImage: File };

/** Как называются результаты: NBP — как SaveImageKJ в Python-версии, GPT — именем исходника. */
const RESULT_NAMES_HINT: Record<CoversFormProps['workflow'], string> = {
  'nbp-covers': 'Результаты — в results/ этого набора: <имя фото>_00001_.png',
  'gpt-covers': 'Результаты — в results/ этого набора под теми же именами',
};

interface CoversFormProps {
  workflow: 'nbp-covers' | 'gpt-covers';
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Обложки: базовое изображение с каждым фото набора. */
export const CoversForm = ({
  workflow,
  photoSets,
  photoSetsLoading,
  disabled,
  onStarted,
}: CoversFormProps) => {
  const { run, loading } = useRequest(
    (values: CoversFormValues) => startCovers(workflow, values),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onSuccess: onStarted, onError: () => undefined },
  );

  return (
    <Form<CoversFormValues>
      name={workflow}
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      onFinish={run}
    >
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
        extra={RESULT_NAMES_HINT[workflow]}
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
