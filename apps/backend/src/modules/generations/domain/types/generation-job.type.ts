import type { GenerationModelVersion } from 'constants/generations';
import type {
  GenerationCountsType,
  GenerationErrorType,
  GenerationItemStatusType,
  GenerationJobStatusType,
  GenerationSourceType,
  GenerationWorkflowType,
} from 'types/generations';
import type { StoredGenerationInputType } from '~/modules/generations/domain/types/generation-input.type';

/** Задача по плану сценария: что уйдёт на вход и как назовётся результат. */
export interface GenerationPlanItemType {
  label: string;
  /** Свой промпт задачи — только у воронки; у остальных промпт общий, во входе генерации. */
  prompt: string | null;
  sources: GenerationSourceType[];
  /** Путь результата в папке генерации: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png». */
  resultName: string;
}

export interface GenerationItemRecordType {
  label: string;
  status: GenerationItemStatusType;
  error: GenerationErrorType | null;
  prompt: string | null;
  sources: GenerationSourceType[];
  /** null — у генераций, записанных до появления истории. */
  resultName: string | null;
  /** Сохранённый результат в описи галереи; null — ещё не сохранён, не получился или удалён. */
  resultFileId: string | null;
  /** Результат удалили по одному — из галереи или истории. */
  resultDeleted: boolean;
}

/** Генерация без задач — для списков и подписчиков. */
export interface GenerationJobSummaryRecordType {
  id: string;
  /** Название — присвоено при запуске; null — у генераций, запущенных до появления названий. */
  name: string | null;
  workflow: GenerationWorkflowType;
  ownerId: string;
  ownerLogin: string;
  status: GenerationJobStatusType;
  /** Место в очереди, с 1; null — генерация не в очереди. */
  queuePosition: number | null;
  /** Набор, в results/ которого ложатся результаты; имя — на момент запуска. */
  resultsSet: { id: string; name: string };
  /** Папка генерации в results/ — появляется, когда генерация начала выполняться. */
  resultsFolder: string | null;
  /** В чьей папке результаты: своя (ID генерации) или исходной — у перезапуска задачи. */
  resultsRunId: string;
  /** Перезапуск задач другой генерации — каких; null — обычный запуск. */
  rerunOf: { jobId: string; itemIndexes: number[] } | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  error: GenerationErrorType | null;
  counts: GenerationCountsType;
  model?: GenerationModelVersion;
  /** Общий промпт; у воронки — null: промпт у каждой задачи свой. */
  prompt: string | null;
  /** Минимальная ширина — только у апскейла. */
  width: number | null;
  /** Растёт с каждым изменением: подписчик отбрасывает изменения старше снимка, который уже отдал. */
  version: number;
}

/** Генерация целиком: с задачами и входом, по которому её выполнит очередь. */
export interface GenerationJobRecordType extends GenerationJobSummaryRecordType {
  input: StoredGenerationInputType;
  items: GenerationItemRecordType[];
}

export interface NewGenerationJobType {
  id: string;
  /** «<ник>_<дд.мм.гггг>_<время в секундах>» — toGenerationName. */
  name: string;
  workflow: GenerationWorkflowType;
  ownerId: string;
  ownerLogin: string;
  input: StoredGenerationInputType;
  resultsSet: { id: string; name: string };
  items: GenerationPlanItemType[];
  createdAt: Date;
}

/** Генерация взята из очереди: задачи — по свежему составу набора, папка результатов создана. */
export interface GenerationJobStartType {
  items: GenerationPlanItemType[];
  resultsFolder: string;
  startedAt: Date;
}

/** Изменение генерации: поля самой генерации и/или статус группы задач. */
export interface GenerationJobPatchType {
  status?: GenerationJobStatusType;
  error?: GenerationErrorType | null;
  finishedAt?: Date;
  items?: {
    indexes: readonly number[];
    status: GenerationItemStatusType;
    error?: GenerationErrorType | null;
  };
}

/** Что получает подписчик: генерация после изменения и изменившиеся задачи. */
export interface GenerationJobChangeType {
  job: GenerationJobSummaryRecordType;
  changedItems: { index: number; item: GenerationItemRecordType }[];
}

/** Страница истории: фильтры уже без «только свои» — вместо него ID владельца. */
export interface GenerationJobsFilterType {
  page: number;
  pageSize: number;
  workflow?: GenerationWorkflowType;
  excludeWorkflow?: GenerationWorkflowType;
  status?: GenerationJobStatusType;
  ownerId?: string;
}

export interface GenerationJobsPageRecordType {
  items: GenerationJobSummaryRecordType[];
  total: number;
}
