import { Flex, Form, Select, Tag } from 'antd';
import {
  GENERATION_MODEL_OPTIONS,
  GENERATION_WORKFLOW_MODELS,
  type GenerationModelVersion,
  type GenerationWorkflowName,
  getGenerationModel,
} from 'constants/generations';

/** Чем генерирует сценарий: модель и разрешение результата, если оно у неё настраивается. */
export const WorkflowModel = ({ workflow }: { workflow: GenerationWorkflowName }) => {
  const { title, resolution } = GENERATION_WORKFLOW_MODELS[workflow];

  return (
    <Flex wrap gap="small" style={{ marginBottom: 24 }}>
      <Tag>{`Модель: ${title}`}</Tag>
      {resolution ? <Tag>{`Разрешение: ${resolution}`}</Tag> : null}
    </Flex>
  );
};

export const WorkflowModelField = ({ workflow }: { workflow: GenerationWorkflowName }) => {
  const version = Form.useWatch<GenerationModelVersion>('model');
  const { resolution } = getGenerationModel(workflow, version);

  return (
    <Form.Item
      name="model"
      label="Версия модели"
      initialValue={GENERATION_WORKFLOW_MODELS[workflow].nodeModel}
      extra={resolution ? `Разрешение: ${resolution}` : undefined}
    >
      <Select
        virtual={false}
        options={GENERATION_MODEL_OPTIONS[workflow].map(({ title, nodeModel }) => ({
          label: title,
          value: nodeModel,
        }))}
      />
    </Form.Item>
  );
};
