/**
 * Не больше max задач сразу, остальные ждут своей очереди по порядку. Для тяжёлой работы в памяти процесса —
 * например, обработки фото: без предела десяток параллельных запросов съел бы память сервера.
 */
export const createLimiter = (max: number) => {
  let active = 0;
  const waiting: (() => void)[] = [];

  const release = () => {
    active--;
    waiting.shift()?.();
  };

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;

    try {
      return await task();
    } finally {
      release();
    }
  };
};
