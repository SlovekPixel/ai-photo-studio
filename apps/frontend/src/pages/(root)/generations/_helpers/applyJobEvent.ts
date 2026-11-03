import type {
  GenerationJobEventType,
  GenerationJobStatusType,
  GenerationJobType,
} from 'types/generations';

/** Генерация не закончилась: ждёт очереди, идёт или дорабатывает после остановки. */
export const isJobActive = (status: GenerationJobStatusType) =>
  status === 'queued' || status === 'running' || status === 'stopping';

/** Событие потока → генерация: снимок заменяет её целиком, изменение правит сводку и задачи. */
export const applyJobEvent = (
  job: GenerationJobType | null,
  event: GenerationJobEventType,
): GenerationJobType | null => {
  if (event.type === 'snapshot') return event.job;
  // изменение без снимка не к чему применить — поток всегда начинается со снимка
  if (!job) return null;

  const items = [...job.items];
  for (const { index, item } of event.items) items[index] = item;

  // в изменении — только сводка: изображения формы и остальные задачи остаются от снимка
  return { ...job, ...event.job, items };
};
