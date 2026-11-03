import { GENERATION_WORKFLOW_TITLES, GENERATION_WORKFLOWS } from 'constants/generations';
import type { GenerationJobStatusType } from 'types/generations';
import { JOB_STATUS_META } from '../_constants';

export const HISTORY_PAGE_SIZE_OPTIONS = [20, 50, 100];

/** Задач на странице списка в просмотре генерации. */
export const ITEMS_PAGE_SIZE = 10;

export const WORKFLOW_OPTIONS = GENERATION_WORKFLOWS.map((workflow) => ({
  value: workflow,
  label: GENERATION_WORKFLOW_TITLES[workflow],
}));

export const STATUS_OPTIONS = Object.entries(JOB_STATUS_META).map(([status, { label }]) => ({
  value: status as GenerationJobStatusType,
  label,
}));
