import CloseOutlined from '@ant-design/icons/es/icons/CloseOutlined';
import { useRequest } from 'ahooks';
import { Alert, App, Button, Flex, Form, InputNumber, Progress, Typography } from 'antd';
import { PHOTO_MAX_SIZE_MB, PHOTO_SET_MAX_PHOTOS } from 'constants/gallery';
import {
  UPSCALE_DEFAULT_WIDTH,
  UPSCALE_MAX_WIDTH,
  UPSCALE_WIDTH_STEP,
} from 'constants/generations';
import { HTTPError } from 'ky';
import { useEffect, useRef, useState } from 'react';
import type { RejectedPhotoType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import { PhotoPicker } from '~/components/photos/PhotoPicker';
import type { PhotoFileSelectionType } from '~/helpers/photoFileSelection';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { toUploadBatches } from '../../../gallery/_helpers/folderSelection';
import { createUpscaleUpload, startUpscale, uploadUpscalePhotos } from '../../_api';
import { toUpscaleSelection } from '../../_helpers/upscaleFiles';
import type { DraftFormProps } from '../WorkflowForm';
import { StartButton } from './StartButton';

interface UpscaleFormProps extends DraftFormProps {
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

interface UpscaleUploadType {
  setId: string;
  received: number;
  processed: number;
  rejected: RejectedPhotoType[];
}

interface UpscaleFormValues {
  selection: PhotoFileSelectionType;
  width: number;
  upload?: UpscaleUploadType;
}

const UpscalePhotosField = ({
  value,
  onChange,
  disabled = false,
}: {
  value?: PhotoFileSelectionType;
  onChange?: (selection: PhotoFileSelectionType | undefined) => void;
  disabled?: boolean;
}) => (
  <Flex vertical gap="small" align="start">
    <Flex gap="small" wrap>
      <PhotoPicker
        disabled={disabled}
        onChange={(files) => onChange?.(toUpscaleSelection(files))}
      />
      {value ? (
        <Button
          disabled={disabled}
          icon={<CloseOutlined />}
          aria-label="Очистить выбор фото"
          onClick={() => onChange?.(undefined)}
        />
      ) : null}
    </Flex>
    <Typography.Text type="secondary">
      {value
        ? `Выбрано фото: ${value.files.length}`
        : `PNG, JPEG и WebP до ${PHOTO_MAX_SIZE_MB} МБ`}
      {value && value.nonImages + value.skipped.length > 0
        ? ` · Пропущено файлов: ${value.nonImages + value.skipped.length}`
        : null}
    </Typography.Text>
  </Flex>
);

/** Апскейл SeedVR2: локальные фото отправляются частями перед постановкой в очередь. */
export const UpscaleForm = ({
  initialValues,
  onDraftChange,
  disabled,
  onStarted,
}: UpscaleFormProps) => {
  const [form] = Form.useForm<UpscaleFormValues>();
  const { message } = App.useApp();
  const updateUsage = useStorageUsageStore((state) => state.setUsage);
  const uploadController = useRef<AbortController>(null);
  const [progress, setProgress] = useState<{ processed: number; total: number }>();
  const uploadState = Form.useWatch('upload', { form, preserve: true });
  const rejected = uploadState?.rejected;

  useEffect(() => () => uploadController.current?.abort(), []);

  const { run, loading } = useRequest(
    async ({ selection, width }: UpscaleFormValues) => {
      const controller = new AbortController();
      uploadController.current = controller;
      const persist = (upload: UpscaleUploadType) => {
        controller.signal.throwIfAborted();
        form.setFieldValue('upload', upload);
        onDraftChange(form.getFieldsValue(true));
        setProgress({ processed: upload.processed, total: selection.files.length });
      };

      try {
        let upload: UpscaleUploadType | undefined = form.getFieldValue('upload');
        if (!upload) {
          setProgress({ processed: 0, total: selection.files.length });
          const set = await createUpscaleUpload(controller.signal);
          upload = { setId: set.id, received: 0, processed: 0, rejected: [] };
          persist(upload);
        }

        for (const batch of toUploadBatches(selection.files.slice(upload.processed))) {
          const result = await uploadUpscalePhotos(upload.setId, batch, controller.signal);
          upload = {
            ...upload,
            received: result.set.photosCount,
            processed: upload.processed + batch.length,
            rejected: [...upload.rejected, ...result.rejected],
          };
          persist(upload);
          updateUsage(result.usage);
        }

        if (upload.received === 0) {
          void message.warning('Ни одно фото не удалось загрузить. Выберите другие файлы.');
          return;
        }

        controller.signal.throwIfAborted();
        return await startUpscale({ setId: upload.setId, width });
      } finally {
        if (!controller.signal.aborted) setProgress(undefined);
        uploadController.current = null;
      }
    },
    {
      manual: true,
      onSuccess: (job) => {
        if (job) onStarted(job);
      },
      onError: (error) => {
        if (!(error instanceof HTTPError) && error.name !== 'AbortError')
          void message.error('Не удалось отправить запрос. Нажмите «Увеличить», чтобы продолжить.');
      },
    },
  );

  return (
    <Form<UpscaleFormValues>
      form={form}
      name="seedvr2-upscale"
      layout="vertical"
      requiredMark={false}
      disabled={disabled || loading}
      initialValues={{ width: UPSCALE_DEFAULT_WIDTH, ...initialValues }}
      onValuesChange={(changed) => {
        if ('selection' in changed) {
          form.setFieldValue('upload', undefined);
        }
        onDraftChange(form.getFieldsValue(true));
      }}
      onFinish={(values) => {
        if (!uploadController.current) run(values);
      }}
    >
      <Form.Item
        name="selection"
        label="Фото с компьютера"
        rules={[
          {
            validator: (_, selection?: PhotoFileSelectionType) => {
              const count = selection?.files.length ?? 0;
              if (count === 0)
                return Promise.reject(new Error('Выберите хотя бы одно подходящее фото'));
              if (count > PHOTO_SET_MAX_PHOTOS)
                return Promise.reject(
                  new Error(`За раз можно загрузить до ${PHOTO_SET_MAX_PHOTOS} фото`),
                );
              return Promise.resolve();
            },
          },
        ]}
      >
        <UpscalePhotosField disabled={disabled || loading} />
      </Form.Item>
      {progress ? (
        <Flex vertical gap={4} style={{ marginBottom: 16 }}>
          <Typography.Text>
            Отправлено фото: {progress.processed} из {progress.total}
          </Typography.Text>
          <Progress
            percent={Math.floor((progress.processed / progress.total) * 100)}
            showInfo={false}
          />
        </Flex>
      ) : null}
      {rejected?.length ? (
        <Alert
          type="warning"
          showIcon
          title={`Сервер пропустил фото: ${rejected.length}`}
          description={rejected
            .slice(0, 5)
            .map(({ name, reason }) => `${name} — ${reason}`)
            .join(', ')}
          style={{ marginBottom: 16 }}
        />
      ) : null}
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
