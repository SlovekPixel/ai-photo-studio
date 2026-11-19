import { Inject, Injectable } from '@nestjs/common';
import type { ComfyServiceStatusType, GenerationsStatusType } from 'types/generations';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  COMFY_CLOUD_PORT,
  type IComfyCloudPort,
} from '~/modules/generations/application/ports/comfy-cloud.port';
import {
  GENERATION_QUEUE_PORT,
  type IGenerationQueuePort,
} from '~/modules/generations/application/ports/generation-queue.port';

/** Готовность к генерации: задан ли ключ, принимает ли его Comfy Cloud и отвечает ли очередь. */
@Injectable()
export class GetGenerationsStatusUseCase {
  /**
   * Принятый ключ больше не проверяется, пока администратор его не сменит. Отказ не запоминается —
   * Cloud мог просто не ответить. Если ключ отзовут, генерация сама скажет, что он неверный.
   */
  private accepted: { apiKey: string; cloud: ComfyServiceStatusType } | null = null;

  constructor(
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
    @Inject(COMFY_CLOUD_PORT)
    private readonly cloud: IComfyCloudPort,
    @Inject(GENERATION_QUEUE_PORT)
    private readonly queue: IGenerationQueuePort,
  ) {}

  async execute(): Promise<GenerationsStatusType> {
    // Redis проверяется каждый раз: он может упасть и подняться, пока открыта страница
    const queueAvailable = await this.queue.isAvailable();
    const apiKey = await this.secrets.get('comfyui');

    if (!apiKey)
      return {
        apiKeyConfigured: false,
        cloud: { ok: false, message: GENERATIONS_MESSAGES.apiKeyMissing },
        queueAvailable,
      };
    if (this.accepted?.apiKey === apiKey)
      return { apiKeyConfigured: true, cloud: this.accepted.cloud, queueAvailable };

    const cloud = await this.cloud.checkConnection();
    this.accepted = cloud.ok ? { apiKey, cloud } : null;

    return { apiKeyConfigured: true, cloud, queueAvailable };
  }
}
