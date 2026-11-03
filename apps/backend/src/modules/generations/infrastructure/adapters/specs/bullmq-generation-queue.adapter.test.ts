import { afterAll, describe, expect, it } from 'vitest';
import { BullmqGenerationQueueAdapter } from '~/modules/generations/infrastructure/adapters/bullmq-generation-queue.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import { flushTestRedis, getTestRedisUrl } from '~/shared/test-utils/test-redis';

// отдельная база Redis: тест не трогает очередь разработки и чистит её за собой
const TEST_REDIS_URL = getTestRedisUrl(15);
const redisReachable = await flushTestRedis(TEST_REDIS_URL);

const createQueue = (url = TEST_REDIS_URL, maxActive = 1) =>
  new BullmqGenerationQueueAdapter(
    createConfigStub({ REDIS_URL: url, GENERATION_MAX_ACTIVE_JOBS: maxActive }),
  );

/** Настоящий Redis (docker compose up -d); без него тест пропускается. */
describe.skipIf(!redisReachable)('BullmqGenerationQueueAdapter', () => {
  const queues: BullmqGenerationQueueAdapter[] = [];
  const track = (queue: BullmqGenerationQueueAdapter) => {
    queues.push(queue);

    return queue;
  };

  afterAll(async () => {
    await Promise.all(queues.map((queue) => queue.onModuleDestroy()));
    await flushTestRedis(TEST_REDIS_URL);
  });

  it('Должен выполнять генерации по одной в порядке постановки и не дублировать повторную', async () => {
    const queue = track(createQueue());
    const processed: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const done = new Promise<void>((resolve) => {
      queue.process(async (jobId) => {
        maxRunning = Math.max(maxRunning, ++running);
        await new Promise((wait) => setTimeout(wait, 30));
        running--;
        processed.push(jobId);
        if (processed.length === 3) resolve();
      });
    });

    await expect(queue.isAvailable()).resolves.toBe(true);
    await queue.enqueue('job-a');
    await queue.enqueue('job-b');
    await queue.enqueue('job-b');
    await queue.enqueue('job-c');
    await done;
    // повтор job-b мог бы прийти четвёртым — даём ему шанс
    await new Promise((wait) => setTimeout(wait, 200));

    expect(processed).toEqual(['job-a', 'job-b', 'job-c']);
    expect(maxRunning).toBe(1);
    // иначе этот обработчик забрал бы задачи следующего теста
    await queue.onModuleDestroy();
    queues.splice(queues.indexOf(queue), 1);
  });

  it('Должен убирать из очереди ещё не взятую генерацию', async () => {
    const producer = track(createQueue());
    await producer.enqueue('job-removed');
    await producer.enqueue('job-kept');
    await producer.remove('job-removed');

    const consumer = track(createQueue());
    const processed: string[] = [];
    await new Promise<void>((resolve) => {
      consumer.process(async (jobId) => {
        processed.push(jobId);
        resolve();
      });
    });
    await new Promise((wait) => setTimeout(wait, 200));

    expect(processed).toEqual(['job-kept']);
  });

  // два ожидания ответа Redis по 3 секунды
  it(
    'Должен честно отвечать, что Redis недоступен, и не ставить генерацию',
    { timeout: 15_000 },
    async () => {
      // порт, на котором никто не слушает
      const queue = track(createQueue('redis://127.0.0.1:1'));

      await expect(queue.isAvailable()).resolves.toBe(false);
      await expect(queue.enqueue('job-x')).rejects.toMatchObject({
        message: 'Очередь генераций недоступна',
        status: 503,
      });
    },
  );
});
