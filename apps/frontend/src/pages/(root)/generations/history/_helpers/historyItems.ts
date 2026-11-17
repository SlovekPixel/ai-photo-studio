import type {
  GenerationItemType,
  GenerationJobType,
  GenerationSourceType,
} from 'types/generations';

export type ItemsFilterType = 'all' | 'done' | 'failed';

/** Задача с номером в генерации, с 1: номер не меняется от фильтра и поиска. */
export type NumberedItemType = GenerationItemType & { number: number };

/** Где взять файл исходника: фото набора, изображение формы запуска или результат генерации (у правки). */
export const toSourcePath = (jobId: string, source: GenerationSourceType): string => {
  switch (source.kind) {
    case 'photo':
      return `photo-sets/${source.setId}/photos/${source.photoId}`;
    case 'result':
      return `photo-sets/${source.setId}/runs/${source.runId}/files/${source.fileId}`;
    case 'input':
      return `generations/jobs/${jobId}/inputs/${source.field}`;
  }
};

/** Ключ исходника в списке задачи: у каждого вида — свой ID. */
export const toSourceKey = (source: GenerationSourceType): string => {
  switch (source.kind) {
    case 'photo':
      return source.photoId;
    case 'result':
      return source.fileId;
    case 'input':
      return source.field;
  }
};

/** Результат лежит в папке генерации в наборе галереи; у правки — в папке правимой генерации. */
export const toResultPath = (job: Pick<GenerationJobType, 'results'>, fileId: string) =>
  `photo-sets/${job.results.setId}/runs/${job.results.runId}/files/${fileId}`;

/** Имена, по которым ищется задача: её подпись, имена исходников и результата. */
const namesOf = (item: GenerationItemType): string[] => [
  item.label,
  ...item.sources.flatMap((source) => (source.kind === 'input' ? [] : [source.name])),
  ...(item.result ? [item.result.name] : []),
];

/** Задачи под фильтром статуса и поиском по именам файлов, без учёта регистра. */
export const filterItems = (
  items: readonly GenerationItemType[],
  filter: ItemsFilterType,
  search: string,
): NumberedItemType[] => {
  const query = search.trim().toLowerCase();

  return items
    .map((item, index) => ({ ...item, number: index + 1 }))
    .filter((item) => filter === 'all' || item.status === filter)
    .filter((item) => !query || namesOf(item).some((name) => name.toLowerCase().includes(query)));
};

/** Длительность генерации: «45 с», «3 мин 05 с», «1 ч 02 мин». */
export const formatDuration = (from: string, to: string): string => {
  const seconds = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');

  if (hours > 0) return `${hours} ч ${pad(minutes)} мин`;
  if (minutes > 0) return `${minutes} мин ${pad(seconds % 60)} с`;

  return `${seconds} с`;
};
