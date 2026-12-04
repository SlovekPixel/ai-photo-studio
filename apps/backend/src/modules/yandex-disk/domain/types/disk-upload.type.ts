import type { DiskUploadStatusName } from 'constants/yandex-disk';

export interface DiskUploadFailureRecordType {
  /** Путь фото в папке генерации; пусто — у результатов, удалённых до выгрузки: имени уже не узнать. */
  name: string;
  message: string;
}

export interface DiskUploadErrorRecordType {
  message: string;
  details?: string;
}

/** Выгрузка результатов генерации на Яндекс Диск — в ai_photo_studio/<folder>. */
export interface DiskUploadRecordType {
  id: string;
  /** Кто выгружает: ход видят только у своих выгрузок. */
  ownerId: string;
  ownerLogin: string;
  /** Генерация, из которой выгрузка; null — выбранные результаты разных генераций (fileIds). */
  setId: string | null;
  runId: string | null;
  /** Выбранные результаты; null — все результаты генерации. */
  fileIds: string[] | null;
  /** Ближайшая общая папка выгружаемых фото внутри ai_photo_studio. */
  folder: string;
  /** Старые задания в очереди сохраняют выбранную вручную папку. */
  bySource?: boolean;
  /** Дата приёма выгрузки по Москве. У заданий со старой раскладкой даты нет. */
  layoutDate?: string | null;
  status: DiskUploadStatusName;
  total: number;
  uploaded: number;
  failed: number;
  /** Первые неудачи с причинами; всего их — failed. */
  failures: DiskUploadFailureRecordType[];
  /** Почему выгрузка прервана — при status = failed. */
  error: DiskUploadErrorRecordType | null;
  createdAt: Date;
  finishedAt: Date | null;
}

export type NewDiskUploadType = Pick<
  DiskUploadRecordType,
  | 'ownerId'
  | 'ownerLogin'
  | 'setId'
  | 'runId'
  | 'fileIds'
  | 'folder'
  | 'bySource'
  | 'layoutDate'
  | 'total'
>;

/** Сколько фото выгружено — или не выгружено, с причиной. */
export type DiskUploadProgressType =
  { uploaded: number } | { failed: number; failure: DiskUploadFailureRecordType };

export interface DiskUploadFinishType {
  status: Extract<DiskUploadStatusName, 'done' | 'failed'>;
  error: DiskUploadErrorRecordType | null;
  finishedAt: Date;
}
