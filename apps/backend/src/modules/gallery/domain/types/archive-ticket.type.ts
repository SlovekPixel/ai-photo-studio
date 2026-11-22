/**
 * Пропуск на скачивание архива: что и кому выдано.
 * Сам токен пропуска сюда не входит: это секрет, хранилище держит только его хэш.
 */
interface ArchiveTicketBaseType {
  /** Кто запросил — для журнала: по ссылке архив скачивается без access-токена. */
  login: string;
}

/** Архив одной генерации — всех её результатов или выбранных. */
export interface RunArchiveTicketType extends ArchiveTicketBaseType {
  scope: 'run';
  setId: string;
  runId: string;
  /** Только эти результаты; null — все. */
  fileIds: string[] | null;
}

/** Выбранные результаты любых генераций — у каждой генерации своя папка в архиве. */
export interface FilesArchiveTicketType extends ArchiveTicketBaseType {
  scope: 'files';
  fileIds: string[];
}

/** Фото запуска «Добавления логотипа» — все или выбранные (modules/logo-overlay). */
export interface LogoRunArchiveTicketType extends ArchiveTicketBaseType {
  scope: 'logo-run';
  runId: string;
  /** Только эти фото; null — все. */
  fileIds: string[] | null;
}

export type ArchiveTicketType =
  RunArchiveTicketType | FilesArchiveTicketType | LogoRunArchiveTicketType;
