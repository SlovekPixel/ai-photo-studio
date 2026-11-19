import { useRequest } from 'ahooks';
import { Form, InputNumber } from 'antd';
import {
  UPSCALE_DEFAULT_WIDTH,
  UPSCALE_MAX_WIDTH,
  UPSCALE_WIDTH_STEP,
} from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { GenerationJobType, UpscaleGenerationType } from 'types/generations';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { startUpscale } from '../../_api';
import { photoSetRules } from '../../_constants';
import { draftValues, resetPickedPhotos } from '../../_helpers/draftValues';
import { PhotoSetSelect } from '../PhotoSetSelect';
import { PickedPhotosField } from '../PickedPhotosField';
import { GenerationNameField } from './GenerationNameField';
import { StartButton } from './StartButton';

interface UpscaleFormProps {
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  /** Фото, отправленные из галереи. */
  draft: GenerationDraftType | null;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

const INITIAL_VALUES: Partial<UpscaleGenerationType> = { width: UPSCALE_DEFAULT_WIDTH };

/** Апскейл SeedVR2: каждое фото набора — или только отобранные — до минимальной ширины. */
export const UpscaleForm = ({
  photoSets,
  photoSetsLoading,
  draft,
  disabled,
  onStarted,
}: UpscaleFormProps) => {
  const [form] = Form.useForm<UpscaleGenerationType>();
  const { run, loading } = useRequest(startUpscale, {
    manual: true,
    onSuccess: onStarted,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Form<UpscaleGenerationType>
      form={form}
      name="seedvr2-upscale"
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      initialValues={{ ...INITIAL_VALUES, ...draftValues(draft) }}
      onValuesChange={(changed) => resetPickedPhotos(form, changed)}
      onFinish={run}
    >
      <GenerationNameField />
      <Form.Item
        name="setId"
        label="Набор с исходными изображениями"
        rules={photoSetRules('Выберите набор с фотографиями')}
        extra={<PickedPhotosField name="photoIds" />}
      >
        <PhotoSetSelect sets={photoSets} loading={photoSetsLoading} />
      </Form.Item>
      <Form.Item
        name="width"
        label="Минимальная ширина итогового изображения"
        rules={[{ required: true, message: 'Введите ширину' }]}
      >
        <InputNumber
          min={1}
          max={UPSCALE_MAX_WIDTH}
          step={UPSCALE_WIDTH_STEP}
          precision={0}
          suffix="px"
          style={{ width: '100%' }}
        />
      </Form.Item>
      <StartButton loading={loading}>Увеличить</StartButton>
    </Form>
  );
};
