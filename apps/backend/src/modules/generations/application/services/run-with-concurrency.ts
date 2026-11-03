/**
 * Как ThreadPoolExecutor в Python-версии: не больше concurrency задач сразу, освободившееся
 * место занимает следующая — пока canStartNext() разрешает. Запущенные задачи дорабатывают.
 * worker не бросает: ошибку своей задачи он записывает сам.
 */
export const runWithConcurrency = async <T>(
  items: readonly T[],
  concurrency: number,
  canStartNext: () => boolean,
  worker: (item: T) => Promise<void>,
): Promise<void> => {
  let next = 0;

  const lane = async () => {
    while (next < items.length && canStartNext()) await worker(items[next++]!);
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
};
