import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import { createQueueUnavailableError } from '~/modules/generations/application/errors/generations-errors';
import type { IGenerationQueuePort } from '~/modules/generations/application/ports/generation-queue.port';

const QUEUE_NAME = 'generations';
// свои ключи в общем Redis: ai-photo-studio:generations:*
const KEY_PREFIX = 'ai-photo-studio';
const JOB_NAME = 'generation';
// без Redis пользователь узнаёт об этом сразу, а не после всех попыток переподключения
const COMMAND_TIMEOUT_MS = 3_000;

interface QueueJobDataType {
  jobId: string;
}

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Redis не ответил за ${ms} мс`)), ms).unref();
    }),
  ]);

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Очередь генераций в Redis через BullMQ. Задача очереди — только ID генерации.
 * Генерации не повторяются сами: упавшая или прерванная рестартом остаётся упавшей —
 * повтор стоил бы кредитов Comfy, решает пользователь.
 */
@Injectable()
export class BullmqGenerationQueueAdapter implements IGenerationQueuePort, OnModuleDestroy {
  private readonly logger = new Logger('Generations');
  private readonly producerConnection: Redis;
  private readonly workerConnection: Redis;
  private readonly queue: Queue<QueueJobDataType>;
  private readonly concurrency: number;
  private worker: Worker<QueueJobDataType> | null = null;
  /** Недоступность Redis пишется в журнал один раз, а не на каждую попытку переподключения. */
  private unavailableReported = false;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    const url = config.get('REDIS_URL');
    this.concurrency = config.get('GENERATION_MAX_ACTIVE_JOBS');
    this.producerConnection = this.watch(new Redis(url));
    // обработчик ждёт Redis сколько угодно и продолжает, когда тот вернётся — так велит BullMQ
    this.workerConnection = this.watch(new Redis(url, { maxRetriesPerRequest: null }));
    this.queue = new Queue<QueueJobDataType>(QUEUE_NAME, {
      connection: this.producerConnection,
      prefix: KEY_PREFIX,
    });
    // без обработчика BullMQ печатает каждую неудачную попытку переподключения
    this.queue.on('error', (error) => this.reportUnavailable(error));
  }

  async isAvailable(): Promise<boolean> {
    try {
      await withTimeout(this.producerConnection.ping(), COMMAND_TIMEOUT_MS);

      return true;
    } catch {
      return false;
    }
  }

  async enqueue(jobId: string): Promise<void> {
    try {
      // ID генерации — ID задачи очереди: повторная постановка (после рестарта) ничего не дублирует
      await withTimeout(
        this.queue.add(JOB_NAME, { jobId }, { jobId, removeOnComplete: true, removeOnFail: true }),
        COMMAND_TIMEOUT_MS,
      );
    } catch (error) {
      throw createQueueUnavailableError(describeError(error));
    }
  }

  async remove(jobId: string): Promise<void> {
    try {
      await withTimeout(this.queue.remove(jobId), COMMAND_TIMEOUT_MS);
    } catch (error) {
      // генерация уже снята с очереди в БД: если её всё же возьмут, она не выполнится
      this.logger.warn(`Не удалось убрать генерацию ${jobId} из очереди: ${describeError(error)}`);
    }
  }

  process(handler: (jobId: string) => Promise<void>): void {
    this.worker = new Worker<QueueJobDataType>(QUEUE_NAME, (job) => handler(job.data.jobId), {
      connection: this.workerConnection,
      prefix: KEY_PREFIX,
      concurrency: this.concurrency,
      // задача, чей обработчик пропал (процесс упал), не перезапускается, а падает
      maxStalledCount: 0,
    });
    this.worker.on('error', (error) => this.reportUnavailable(error));
  }

  async onModuleDestroy(): Promise<void> {
    // не ждём идущие генерации: их прерывает GenerationRunnerService, а запись в БД — его забота
    await this.worker?.close(true);
    await this.queue.close();
    this.producerConnection.disconnect();
    this.workerConnection.disconnect();
  }

  private watch(connection: Redis): Redis {
    connection.on('error', (error) => this.reportUnavailable(error));
    connection.on('ready', () => {
      if (!this.unavailableReported) return;

      this.unavailableReported = false;
      this.logger.log('Redis снова доступен: очередь генераций работает');
    });

    return connection;
  }

  private reportUnavailable(error: unknown): void {
    if (this.unavailableReported) return;

    this.unavailableReported = true;
    this.logger.warn(`Redis недоступен — очередь генераций стоит: ${describeError(error)}`);
  }
}
