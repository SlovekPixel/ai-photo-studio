import type { GenerationWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { CoversForm } from './forms/CoversForm';
import { FunnelAdaptiveForm } from './forms/FunnelAdaptiveForm';
import { FunnelForm } from './forms/FunnelForm';
import { UpscaleForm } from './forms/UpscaleForm';

interface WorkflowFormProps {
  workflow: GenerationWorkflowName;
  /** Наборы галереи — исходники и место для результатов. */
  photoSets: PhotoSetType[];
  photoSetsLoading: boolean;
  /** Фото, отправленные из галереи: встают в поля формы. */
  draft: GenerationDraftType | null;
  disabled: boolean;
  onStarted: (job: GenerationJobType) => void;
}

/** Настройки сценария: у обложек и адаптива воронки формы общие для NBP, GPT и Seedream. */
export const WorkflowForm = ({ workflow, ...props }: WorkflowFormProps) => {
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
