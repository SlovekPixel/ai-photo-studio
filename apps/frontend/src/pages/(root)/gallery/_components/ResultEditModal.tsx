import { useRequest } from 'ahooks';
import { Flex, Form, Image, Input, Modal, Segmented, Spin, theme, Typography } from 'antd';
import {
  GENERATION_WORKFLOW_MODELS,
  type GenerationEditWorkflowName,
  type GenerationWorkflowName,
  PROMPT_MAX_LENGTH,
} from 'constants/generations';
import type { PhotoType } from 'types/gallery';
import { usePhotoUrl } from '../_hooks/usePhotoUrl';

interface ResultEditModalProps {
  /** Результат, который правится; null — окно закрыто. */
  file: PhotoType | null;
  /** Откуда брать файл результата (toFilesPath). */
  filesPath: string;
  /** Сценарий правимой генерации: по нему — модель правки по умолчанию. */
  runWorkflow: GenerationWorkflowName;
  onCancel: () => void;
  onSubmit: (workflow: GenerationEditWorkflowName, prompt: string) => Promise<void>;
}

interface FormValuesType {
  workflow: GenerationEditWorkflowName;
  prompt: string;
}

const PREVIEW_HEIGHT = 240;

const MODEL_HINTS: Record<GenerationEditWorkflowName, string> = {
  'nbp-edit': 'соотношение сторон — как у исходного',
  'gpt-edit': 'размер — как у исходного',
};

const MODEL_OPTIONS = (['nbp-edit', 'gpt-edit'] as const).map((workflow) => ({
  value: workflow,
  label: GENERATION_WORKFLOW_MODELS[workflow].title,
}));

/** Править той же моделью, что делала генерацию, — так правка выглядит как соседние результаты. */
const defaultEditWorkflow = (runWorkflow: GenerationWorkflowName): GenerationEditWorkflowName =>
  runWorkflow.startsWith('gpt-') ? 'gpt-edit' : 'nbp-edit';

const Preview = ({ filesPath, file }: { filesPath: string; file: PhotoType }) => {
  const { token } = theme.useToken();
  const { url, failed } = usePhotoUrl(filesPath, file.id);

  return (
    <Flex
      align="center"
      justify="center"
      style={{
        height: PREVIEW_HEIGHT,
        background: token.colorFillQuaternary,
        borderRadius: token.borderRadiusLG,
        overflow: 'hidden',
      }}
    >
      {url ? (
        <Image
          src={url}
          alt={file.name}
          preview={false}
          styles={{ image: { maxHeight: PREVIEW_HEIGHT, objectFit: 'contain' } }}
        />
      ) : failed ? (
        <Typography.Text type="secondary">Не удалось загрузить результат</Typography.Text>
      ) : (
        <Spin />
      )}
    </Flex>
  );
};

interface ResultEditFormProps {
  runWorkflow: GenerationWorkflowName;
  disabled: boolean;
  onFinish: (values: FormValuesType) => void;
}

/** Форма живёт, пока открыто окно: каждая правка начинается с чистого промпта. */
const ResultEditForm = ({ runWorkflow, disabled, onFinish }: ResultEditFormProps) => {
  const [form] = Form.useForm<FormValuesType>();
  const initialWorkflow = defaultEditWorkflow(runWorkflow);
  const workflow = Form.useWatch('workflow', form) ?? initialWorkflow;

  return (
    <Form<FormValuesType>
      form={form}
      id="result-edit"
      name="result-edit"
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      initialValues={{ workflow: initialWorkflow }}
      onFinish={onFinish}
    >
      <Form.Item name="workflow" label="Модель" extra={MODEL_HINTS[workflow]}>
        <Segmented<GenerationEditWorkflowName> options={MODEL_OPTIONS} block />
      </Form.Item>
      <Form.Item
        name="prompt"
        label="Что поменять"
        rules={[
          { required: true, whitespace: true, message: 'Опишите, что поменять' },
          { max: PROMPT_MAX_LENGTH, message: `Промпт — не длиннее ${PROMPT_MAX_LENGTH} символов` },
        ]}
      >
        <Input.TextArea
          autoSize={{ minRows: 3, maxRows: 8 }}
          placeholder="Например: убери надпись в правом верхнем углу, остальное не меняй"
        />
      </Form.Item>
    </Form>
  );
};

/**
 * Точечная правка одного результата: что поменять — словами. Правленый файл ляжет в эту же генерацию
 * рядом с исходным, а сам исходный не изменится — неудачную правку можно просто удалить.
 */
export const ResultEditModal = ({
  file,
  filesPath,
  runWorkflow,
  onCancel,
  onSubmit,
}: ResultEditModalProps) => {
  const { run: submit, loading } = useRequest(
    async ({ workflow, prompt }: FormValuesType) => onSubmit(workflow, prompt.trim()),
    // текст ошибки (уже есть генерация, нет ключа) уже показан глобальным toast; окно остаётся открытым
    { manual: true, onError: () => undefined },
  );

  return (
    <Modal
      title={file ? `Правка «${file.name}»` : 'Правка'}
      open={file !== null}
      okText="Отправить на правку"
      cancelText="Отмена"
      okButtonProps={{ htmlType: 'submit', form: 'result-edit' }}
      confirmLoading={loading}
      onCancel={onCancel}
      destroyOnHidden
      width={560}
    >
      {file ? (
        <Flex vertical gap="middle">
          <Preview filesPath={filesPath} file={file} />
          <Typography.Text type="secondary">
            Правка ляжет в эту же генерацию рядом с исходным — с припиской _edit1, _edit2… Исходный
            результат не изменится.
          </Typography.Text>
          <ResultEditForm runWorkflow={runWorkflow} disabled={loading} onFinish={submit} />
        </Flex>
      ) : null}
    </Modal>
  );
};
