import type { GenerationErrorType, GenerationJobStatusType } from 'types/generations';
import type {
  GenerationJobChangeType,
  GenerationJobPatchType,
  GenerationJobRecordType,
  GenerationJobsFilterType,
  GenerationJobsPageRecordType,
  GenerationJobStartType,
  GenerationJobSummaryRecordType,
  NewGenerationJobType,
} from '~/modules/generations/domain/types/generation-job.type';

export const GENERATION_JOBS_STORE_PORT = Symbol('IGenerationJobsStorePort');

export type GenerationJobCreateResultType = 'created' | 'owner-busy';

export interface GenerationJobCloseType {
  status: Extract<GenerationJobStatusType, 'stopped' | 'failed'>;
  error: GenerationErrorType | null;
  finishedAt: Date;
}

/**
 * Генерации — история целиком: хранятся, пока их не удалят. Очередь в Redis знает только их ID.
 * Переходы из очереди атомарны: остановка и взятие в работу не могут случиться оба.
 */
export interface IGenerationJobsStorePort {
  /** Ставит генерацию в очередь, если у владельца нет другой незакончившейся. */
  create(job: NewGenerationJobType): Promise<GenerationJobCreateResultType>;
  findById(id: string): Promise<GenerationJobRecordType | null>;
  /** Страница истории под фильтрами, новые первыми. */
  findPage(filter: GenerationJobsFilterType): Promise<GenerationJobsPageRecordType>;
  /** Незакончившиеся генерации пользователя: в очереди, в работе, останавливаются. */
  findActiveByOwner(ownerId: string): Promise<GenerationJobSummaryRecordType[]>;
  findByStatus(
    statuses: readonly GenerationJobStatusType[],
  ): Promise<GenerationJobSummaryRecordType[]>;
  /** queued → running; задачи заменяются свежими. null — генерацию уже сняли с очереди. */
  start(id: string, start: GenerationJobStartType): Promise<GenerationJobSummaryRecordType | null>;
  /** Снимает с очереди: queued → stopped/failed, задачи — «не запущены». null — уже не в очереди. */
  closeQueued(
    id: string,
    close: GenerationJobCloseType,
  ): Promise<GenerationJobSummaryRecordType | null>;
  update(id: string, patch: GenerationJobPatchType): Promise<GenerationJobSummaryRecordType | null>;
  /** Задача сохранила результат: его ID в описи галереи. Подписчики узнают о нём со статусом «готово». */
  setItemResult(id: string, index: number, resultFileId: string): Promise<void>;
  /**
   * Результат удалили по одному: задача, которая его сохранила, остаётся, но без файла и с пометкой «удалён».
   * Это может быть и перезапуск задачи — его файл лежит в папке исходной генерации. Подписчики узнают сразу.
   * false — ни одна задача такой результат не сохраняла.
   */
  markResultDeleted(resultFileId: string): Promise<boolean>;
  /** Удаляет генерацию вместе с задачами; false — её нет. */
  delete(id: string): Promise<boolean>;
  /** Подписка на изменения генерации, в том числе на сдвиг очереди. Возвращает отписку. */
  subscribe(id: string, listener: (change: GenerationJobChangeType) => void): () => void;
}
