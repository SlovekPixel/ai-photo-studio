import type { GenerationWorkflowName } from 'constants/generations';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { useAuthStore } from '~/pages/(auth)/_store';
import { draftValues } from './draftValues';

export type WorkflowDraftValues = Record<string, unknown>;

// Файлы из полей загрузки храним в памяти вместе с остальными полями текущей сессии.
const drafts = new Map<GenerationWorkflowName, WorkflowDraftValues>();

useAuthStore.subscribe((current, previous) => {
  if (current.user?.id !== previous.user?.id || current.status === 'anonymous') drafts.clear();
});

export const getWorkflowDraft = (workflow: GenerationWorkflowName) => drafts.get(workflow);

export const saveWorkflowDraft = (workflow: GenerationWorkflowName, values: WorkflowDraftValues) =>
  drafts.set(workflow, values);

export const clearWorkflowDraft = (workflow: GenerationWorkflowName) => drafts.delete(workflow);

export const applyGalleryPhotosToDraft = (draft: GenerationDraftType) =>
  saveWorkflowDraft(draft.workflow, { ...getWorkflowDraft(draft.workflow), ...draftValues(draft) });
