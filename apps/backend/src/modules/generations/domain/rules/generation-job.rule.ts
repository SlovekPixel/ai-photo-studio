import type { AuthUserType } from 'types/auth';
import type {
  GenerationCountsType,
  GenerationItemStatusType,
  GenerationJobStatusType,
} from 'types/generations';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';

const ACTIVE_ITEM_STATUSES: ReadonlySet<GenerationItemStatusType> = new Set([
  'uploading',
  'queued',
  'running',
  'saving',
]);

/** Задача уже в работе: загружается, ждёт или выполняется в ComfyUI, сохраняется. */
export const isItemActive = (status: GenerationItemStatusType): boolean =>
  ACTIVE_ITEM_STATUSES.has(status);

/** Генерация не закончилась: ждёт очереди, работает или дорабатывает после запроса остановки. */
export const isJobActive = (status: GenerationJobStatusType): boolean =>
  status === 'queued' || status === 'running' || status === 'stopping';

/** Счётчики генерации по числу задач в каждом статусе. */
export const countItemStatuses = (
  statuses: Iterable<readonly [GenerationItemStatusType, number]>,
): GenerationCountsType => {
  const counts: GenerationCountsType = {
    total: 0,
    pending: 0,
    active: 0,
    done: 0,
    failed: 0,
    skipped: 0,
  };

  for (const [status, total] of statuses) {
    counts.total += total;
    if (ACTIVE_ITEM_STATUSES.has(status)) counts.active += total;
    else counts[status as 'pending' | 'done' | 'failed' | 'skipped'] += total;
  }

  return counts;
};

/** Итог генерации: ошибка, прервавшая её, важнее остановки пользователем. */
export const resolveFinalStatus = ({
  stopRequested,
  failed,
}: {
  stopRequested: boolean;
  failed: boolean;
}): GenerationJobStatusType => {
  if (failed) return 'failed';

  return stopRequested ? 'stopped' : 'completed';
};

/** Генерацию смотрят все, а останавливает и удаляет тот, кто её запустил, и администратор. */
export const canManageJob = (
  job: Pick<GenerationJobRecordType, 'ownerId'>,
  user: Pick<AuthUserType, 'id' | 'isAdmin'>,
): boolean => user.isAdmin || job.ownerId === user.id;
