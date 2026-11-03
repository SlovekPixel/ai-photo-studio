export const GENERATION_QUEUE_PORT = Symbol('IGenerationQueuePort');

/**
 * Очередь генераций (BullMQ в Redis): генерации выполняются по очереди, не больше
 * GENERATION_MAX_ACTIVE_JOBS сразу. В очереди только ID — генерация целиком лежит в БД.
 */
export interface IGenerationQueuePort {
  /** Отвечает ли очередь: без неё генерацию не поставить. Не бросает. */
  isAvailable(): Promise<boolean>;
  /** В конец очереди; повторная постановка того же ID ничего не меняет. Недоступна — ErrorWithDetails 503. */
  enqueue(jobId: string): Promise<void>;
  /** Убирает ещё не взятую генерацию. Не бросает: снятая с очереди генерация всё равно не выполнится. */
  remove(jobId: string): Promise<void>;
  /** Кто выполняет генерации; вызывается один раз при старте. */
  process(handler: (jobId: string) => Promise<void>): void;
}
