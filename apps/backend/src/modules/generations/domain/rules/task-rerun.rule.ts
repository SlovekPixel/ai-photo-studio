import type { GenerationWorkflowType } from 'types/generations';
import type { GenerationItemRecordType } from '~/modules/generations/domain/types/generation-job.type';

const firstPhotoOf = ({ sources }: Pick<GenerationItemRecordType, 'sources'>): string | null => {
  const [first] = sources;

  return first?.kind === 'photo' ? first.photoId : null;
};

/**
 * Номер, по которому сценарий выбрал ветку шаблона для этой задачи, — перезапуск идёт по той же ветке.
 * Обычно это номер задачи. У адаптива NBP — номер фото набора 2: задачи идут по фото набора 1,
 * внутри — по всем фото набора 2, так что номер — позиция задачи в группе с тем же фото набора 1.
 */
export const toRerunTaskIndex = (
  workflow: GenerationWorkflowType,
  items: readonly Pick<GenerationItemRecordType, 'sources'>[],
  itemIndex: number,
): number => {
  if (workflow !== 'nbp-funnel-adaptive') return itemIndex;

  const first = firstPhotoOf(items[0]!);
  const groupSize = items.filter((item) => firstPhotoOf(item) === first).length;

  return itemIndex % Math.max(groupSize, 1);
};
