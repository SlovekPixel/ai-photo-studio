import { Flex, Tag } from 'antd';
import { GENERATION_WORKFLOW_MODELS, type GenerationWorkflowName } from 'constants/generations';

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
