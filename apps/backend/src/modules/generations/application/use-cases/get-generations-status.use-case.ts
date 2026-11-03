import { Inject, Injectable } from '@nestjs/common';
import type { ComfyServiceStatusType, GenerationsStatusType } from 'types/generations';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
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
   * Принятый ключ больше не проверяется: он из env и до рестарта не меняется. Отказ не запоминается —
   * Cloud мог просто не ответить. Если ключ отзовут, генерация сама скажет, что он неверный.
   */
  private accepted: ComfyServiceStatusType | null = null;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
    @Inject(COMFY_CLOUD_PORT)
    private readonly cloud: IComfyCloudPort,
    @Inject(GENERATION_QUEUE_PORT)
    private readonly queue: IGenerationQueuePort,
  ) {}

  async execute(): Promise<GenerationsStatusType> {
    // Redis проверяется каждый раз: он может упасть и подняться, пока открыта страница
    const queueAvailable = await this.queue.isAvailable();

    if (!this.accepted) {
      const cloud = await this.cloud.checkConnection();
      if (cloud.ok) this.accepted = cloud;

      return {
        apiKeyConfigured: Boolean(this.config.get('COMFYUI_API_KEY')),
        cloud,
        queueAvailable,
      };
    }

    return { apiKeyConfigured: true, cloud: this.accepted, queueAvailable };
  }
}
