import type { GenerationItemStatusType } from 'types/generations';
import type { GenerationPlanItemType } from '~/modules/generations/domain/types/generation-job.type';

/** Чем сценарий управляет ходом генерации. */
export interface GenerationRunContextType {
  /** Срабатывает только при остановке сервера: мягкая остановка ждёт запущенные задачи. */
  readonly signal: AbortSignal;
  /** Можно ли брать следующую задачу: не было остановки и ошибки, прервавшей генерацию. */
  canStartNext(): boolean;
  setStatus(indexes: readonly number[], status: GenerationItemStatusType): Promise<void>;
  /** Задачи завершились ошибкой. Ошибка, после которой упадут и остальные, останавливает генерацию. */
  fail(indexes: readonly number[], error: unknown): Promise<void>;
  /** Результат задачи — в папку генерации в results/ набора; name — путь внутри неё. */
  saveResult(index: number, name: string, data: Buffer): Promise<void>;
}

/** Проверенный и разложенный на задачи запуск. Ошибка из run прерывает генерацию целиком. */
export interface GenerationPlanType {
  /** Набор, в results/ которого лягут результаты. */
  resultsSet: { id: string; name: string };
  /**
   * Папка исходной генерации — у перезапуска задачи: новый результат ложится рядом с прежним.
   * Автор и время начала — исходной: по ним папка заводится заново, если её убрали пустой.
   * Нет — генерация заводит в results/ свою папку.
   */
  resultsRun?: {
    id: string;
    name: string | null;
    ownerId: string;
    ownerLogin: string;
    startedAt: Date;
  };
  /** Задачи по порядку: что у каждой на входе и как назовётся результат — для хода и истории. */
  items: GenerationPlanItemType[];
  run(context: GenerationRunContextType): Promise<void>;
}

/**
 * Сценарий генерации: проверяет вход (ошибки — 400) и строит план по текущему составу наборов.
 * Вызывается дважды: при постановке в очередь — проверить и показать задачи,
 * при взятии из очереди — выполнить: наборы могли измениться, пока генерация ждала.
 */
export interface IGenerationScenario<TInput> {
  prepare(input: TInput, options?: GenerationPlanOptionsType): Promise<GenerationPlanType>;
}

export interface GenerationPlanOptionsType {
  /** При выполнении сохраняем совместимость с подборками, уже принятыми в очередь. */
  validatePhotoSections?: boolean;
}
