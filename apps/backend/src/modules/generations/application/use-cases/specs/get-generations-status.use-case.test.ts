import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { IComfyCloudPort } from '~/modules/generations/application/ports/comfy-cloud.port';
import { GetGenerationsStatusUseCase } from '~/modules/generations/application/use-cases/get-generations-status.use-case';
import { InMemoryGenerationQueueAdapter } from '~/modules/generations/specs/in-memory-generation-queue';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const ACCEPTED = { ok: true, message: 'Comfy Cloud доступен, ключ принят' };
const UNAVAILABLE = { ok: false, message: 'Comfy Cloud недоступен' };

describe('GetGenerationsStatusUseCase', () => {
  it('Должен проверять ключ в Cloud один раз и дальше отвечать запомненным', async () => {
    const cloud = mock<IComfyCloudPort>();
    cloud.checkConnection.mockResolvedValue(ACCEPTED);
    const useCase = new GetGenerationsStatusUseCase(
      createConfigStub({ COMFYUI_API_KEY: 'key' }),
      cloud,
      new InMemoryGenerationQueueAdapter(),
    );

    for (let request = 0; request < 3; request++)
      await expect(useCase.execute()).resolves.toEqual({
        apiKeyConfigured: true,
        cloud: ACCEPTED,
        queueAvailable: true,
      });
    expect(cloud.checkConnection).toHaveBeenCalledTimes(1);
  });

  it('Должен перепроверять, пока Cloud ключ не принял', async () => {
    const cloud = mock<IComfyCloudPort>();
    cloud.checkConnection.mockResolvedValueOnce(UNAVAILABLE).mockResolvedValue(ACCEPTED);
    const useCase = new GetGenerationsStatusUseCase(
      createConfigStub({ COMFYUI_API_KEY: 'key' }),
      cloud,
      new InMemoryGenerationQueueAdapter(),
    );

    await expect(useCase.execute()).resolves.toMatchObject({ cloud: UNAVAILABLE });
    await expect(useCase.execute()).resolves.toMatchObject({ cloud: ACCEPTED });
    await useCase.execute();

    expect(cloud.checkConnection).toHaveBeenCalledTimes(2);
  });

  it('Должен каждый раз заново спрашивать, отвечает ли очередь', async () => {
    const cloud = mock<IComfyCloudPort>();
    cloud.checkConnection.mockResolvedValue(ACCEPTED);
    const queue = new InMemoryGenerationQueueAdapter();
    const useCase = new GetGenerationsStatusUseCase(
      createConfigStub({ COMFYUI_API_KEY: 'key' }),
      cloud,
      queue,
    );

    await expect(useCase.execute()).resolves.toMatchObject({ queueAvailable: true });
    queue.available = false;
    await expect(useCase.execute()).resolves.toMatchObject({ queueAvailable: false });
  });
});
