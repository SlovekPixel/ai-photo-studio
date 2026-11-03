import { createQueueUnavailableError } from '~/modules/generations/application/errors/generations-errors';
import type { IGenerationQueuePort } from '~/modules/generations/application/ports/generation-queue.port';

/**
 * Очередь без Redis — для тестов: та же семантика, что у BullMQ-адаптера. Генерации — по одной,
 * повторная постановка того же ID ничего не дублирует. available = false — Redis «лежит».
 */
export class InMemoryGenerationQueueAdapter implements IGenerationQueuePort {
  available = true;
  readonly waiting: string[] = [];
  private handler: ((jobId: string) => Promise<void>) | null = null;
  private active: Promise<void> | null = null;

  async isAvailable(): Promise<boolean> {
    return this.available;
  }

  async enqueue(jobId: string): Promise<void> {
    if (!this.available) throw createQueueUnavailableError('очередь выключена тестом');

    if (!this.waiting.includes(jobId)) this.waiting.push(jobId);
    this.drain();
  }

  async remove(jobId: string): Promise<void> {
    const index = this.waiting.indexOf(jobId);
    if (index !== -1) this.waiting.splice(index, 1);
  }

  process(handler: (jobId: string) => Promise<void>): void {
    this.handler = handler;
    this.drain();
  }

  /** Ждёт, пока очередь опустеет: все поставленные генерации выполнены. */
  async idle(): Promise<void> {
    while (this.active) await this.active;
  }

  private drain(): void {
    if (this.active || !this.handler) return;

    const jobId = this.waiting.shift();
    if (!jobId) return;

    this.active = this.handler(jobId)
      .catch(() => undefined)
      .finally(() => {
        this.active = null;
        this.drain();
      });
  }
}
