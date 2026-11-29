import { GENERATION_WORKFLOW_TITLES, GENERATION_WORKFLOWS } from 'constants/generations';
import type { GenerationJobStatusType } from 'types/generations';
import { JOB_STATUS_META } from '../_constants';

export const HISTORY_PAGE_SIZE_OPTIONS = [20, 50, 100];

export const WORKFLOW_OPTIONS = GENERATION_WORKFLOWS.filter(
  (workflow) => workflow !== 'seedvr2-upscale',
).map((workflow) => ({ value: workflow, label: GENERATION_WORKFLOW_TITLES[workflow] }));

export const STATUS_OPTIONS = Object.entries(JOB_STATUS_META).map(([status, { label }]) => ({
  value: status as GenerationJobStatusType,
  label,
}));
