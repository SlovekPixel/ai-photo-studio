import type { ResultRunType } from 'types/gallery';

/**
 * С какой папки на Яндекс Диске начать выгрузку результатов: с названия генерации,
 * а у старых, без названия, — с набора и папки генерации, как у архива.
 */
export const diskFolderOf = (run: Pick<ResultRunType, 'name' | 'folder'>, setName: string) =>
  run.name ?? `${setName}_${run.folder}`;
