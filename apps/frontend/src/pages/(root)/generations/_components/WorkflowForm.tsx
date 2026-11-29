import CloseOutlined from '@ant-design/icons/es/icons/CloseOutlined';
import { Button, Flex } from 'antd';
import { GENERATION_WORKFLOW_MODELS, type GenerationWorkflowName } from 'constants/generations';
import { useState } from 'react';
import type { PhotoSetType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import { useAuthStore } from '~/pages/(auth)/_store';
import {
  clearWorkflowDraft,
  getWorkflowDraft,
  saveWorkflowDraft,
  type WorkflowDraftValues,
} from '../_helpers/workflowDrafts';
import { CoversForm } from './forms/CoversForm';
import { FunnelAdaptiveForm } from './forms/FunnelAdaptiveForm';
import { FunnelForm } from './forms/FunnelForm';
import { UpscaleForm } from './forms/UpscaleForm';

interface WorkflowFormProps {
  workflow: GenerationWorkflowName;
  /** Наборы галереи — исходники и место для результатов. */
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

export interface DraftFormProps {
  initialValues: WorkflowDraftValues;
  onDraftChange: (values: WorkflowDraftValues) => void;
}

const defaultsFor = (workflow: GenerationWorkflowName): WorkflowDraftValues =>
  workflow === 'seedvr2-upscale' ? {} : { model: GENERATION_WORKFLOW_MODELS[workflow].nodeModel };

/** Настройки сценария: у обложек и адаптива воронки формы общие для NBP, GPT и Seedream. */
export const WorkflowForm = ({ userId, ...props }: WorkflowFormProps & { userId?: string }) => {
  const { workflow } = props;
  const [revision, setRevision] = useState(0);
  const [initialValues, setInitialValues] = useState(() => ({
    ...defaultsFor(workflow),
    ...getWorkflowDraft(workflow),
  }));
  const reset = () => {
    clearWorkflowDraft(workflow);
    setInitialValues(defaultsFor(workflow));
    setRevision((value) => value + 1);
  };

  return (
    <Flex vertical gap="small">
      <Button
        icon={<CloseOutlined aria-hidden />}
        onClick={reset}
        style={{ alignSelf: 'flex-end' }}
      >
        Очистить настройки
      </Button>
      <WorkflowFields
        key={revision}
        {...props}
        initialValues={initialValues}
        onDraftChange={(values) => {
          if (useAuthStore.getState().user?.id === userId) saveWorkflowDraft(workflow, values);
        }}
      />
    </Flex>
  );
};

const WorkflowFields = ({ workflow, ...props }: WorkflowFormProps & DraftFormProps) => {
  switch (workflow) {
    case 'nbp-covers':
    case 'gpt-covers':
    case 'seedream-covers':
      return <CoversForm workflow={workflow} {...props} />;
    case 'nbp-funnel-adaptive':
    case 'gpt-funnel-adaptive':
    case 'seedream-funnel-adaptive':
      return <FunnelAdaptiveForm workflow={workflow} {...props} />;
    case 'nbp-funnel':
      return <FunnelForm {...props} />;
    case 'seedvr2-upscale':
      return <UpscaleForm {...props} />;
  }
};
