import { GENERATION_PROMPT_WORKFLOWS } from 'constants/generations';
import type { GenerationItemType, GenerationJobType } from 'types/generations';
import type { SelectablePhotoType } from '~/hooks/usePhotoSelection';
import { isJobActive } from './applyJobEvent';

/**
 * Что в плитке ленты: результат; удалён; задача упала, не запускалась или результат не записался;
 * задача в работе или ждёт своей очереди.
 */
export type FeedTileKindType =
  'result' | 'deleted' | 'failed' | 'skipped' | 'missing' | 'active' | 'pending';

/** Плитка ленты — задача генерации; выбирается галочкой, её ID — генерация и номер задачи. */
export interface FeedTileType extends SelectablePhotoType {
  job: GenerationJobType;
  /** Номер задачи в генерации, с 0. */
  index: number;
  item: GenerationItemType;
  kind: FeedTileKindType;
  /** Файл результата, если он есть. */
  fileId: string | null;
}

export const tileKindOf = (item: GenerationItemType): FeedTileKindType => {
  if (item.result?.fileId && !item.result.deleted) return 'result';
  if (item.result?.deleted) return 'deleted';
  if (item.status === 'failed') return 'failed';
  if (item.status === 'skipped') return 'skipped';
  if (item.status === 'done') return 'missing';

  return item.status === 'pending' ? 'pending' : 'active';
};

/** Задачи всех генераций ленты по порядку: свежие генерации первыми, в каждой — задачи по номеру. */
export const toFeedTiles = (jobs: readonly GenerationJobType[]): FeedTileType[] =>
  jobs.flatMap((job) =>
    job.items.map((item, index) => {
      const kind = tileKindOf(item);

      return {
        id: `${job.id}:${index}`,
        name: item.label,
        job,
        index,
        item,
        kind,
        fileId: kind === 'result' ? item.result!.fileId : null,
      };
    }),
  );

/** Выбрать галочкой можно готовое и неудавшееся; идущее и ждущее — нет, с ним пока нечего делать. */
export const isTileSelectable = ({ kind }: FeedTileType) => kind !== 'active' && kind !== 'pending';

/** С каким промптом задача выполнялась: свой у задачи воронки, общий у остальных. */
export const promptOf = ({ item, job }: Pick<FeedTileType, 'item' | 'job'>): string =>
  item.prompt ?? job.prompt ?? '';

/**
 * Почему выбранные нельзя перегенерировать; null — можно. Перегенерация — новая генерация того же сценария
 * на задачи одной генерации: у пользователя в работе одна за раз.
 */
export const rerunBlockOf = (tiles: readonly Pick<FeedTileType, 'job'>[]): string | null => {
  const [first] = tiles;
  if (!first) return 'Ничего не выбрано';
  if (tiles.some(({ job }) => job.id !== first.job.id))
    return 'Перегенерировать за раз можно фото одной генерации';

  const { job } = first;
  if (!GENERATION_PROMPT_WORKFLOWS.includes(job.workflow)) return 'У апскейла нет промпта';
  if (isJobActive(job.status)) return 'Генерация ещё идёт';
  if (!job.canManage) return 'Перегенерировать может автор генерации или администратор';

  return null;
};
