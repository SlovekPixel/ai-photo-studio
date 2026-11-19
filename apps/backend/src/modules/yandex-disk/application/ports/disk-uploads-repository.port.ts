import type { DiskUploadStatusName } from 'constants/yandex-disk';
import type {
  DiskUploadFinishType,
  DiskUploadProgressType,
  DiskUploadRecordType,
  NewDiskUploadType,
} from '~/modules/yandex-disk/domain/types/disk-upload.type';

export const DISK_UPLOADS_REPOSITORY_PORT = Symbol('IDiskUploadsRepositoryPort');

/** owner-busy — у пользователя уже есть выгрузка в очереди или в работе. */
export type CreateDiskUploadResultType = DiskUploadRecordType | 'owner-busy';

/** Выгрузки на Яндекс Диск — переживают рестарт: прерванная им видна как прерванная, а не идущая вечно. */
export interface IDiskUploadsRepositoryPort {
  /** Новая выгрузка — в очереди, если у пользователя нет идущей: проверка и запись — одной операцией. */
  create(upload: NewDiskUploadType): Promise<CreateDiskUploadResultType>;
  /** Есть ли у пользователя выгрузка в очереди или в работе. */
  hasActive(ownerId: string): Promise<boolean>;
  findById(id: string): Promise<DiskUploadRecordType | null>;
  /** Выгрузки пользователя, начатые не раньше since; новые первыми. */
  findByOwner(ownerId: string, since: Date, limit: number): Promise<DiskUploadRecordType[]>;
  findByStatus(statuses: readonly DiskUploadStatusName[]): Promise<DiskUploadRecordType[]>;
  /** queued → running; false — выгрузка уже не в очереди. */
  start(id: string): Promise<boolean>;
  /** Прибавляет выгруженные или невыгруженные; причина запоминается, пока причин меньше maxFailures. */
  addProgress(id: string, progress: DiskUploadProgressType, maxFailures: number): Promise<void>;
  finish(id: string, finish: DiskUploadFinishType): Promise<void>;
  /** Убирает закончившиеся раньше before; сколько убрано. */
  deleteFinishedBefore(before: Date): Promise<number>;
}
