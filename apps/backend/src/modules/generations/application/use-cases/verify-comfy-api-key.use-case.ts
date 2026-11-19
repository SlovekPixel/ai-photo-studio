import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  COMFY_CLOUD_PORT,
  type IComfyCloudPort,
} from '~/modules/generations/application/ports/comfy-cloud.port';
import { ComfyError } from '~/modules/generations/domain/errors/comfy.error';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Принимает ли Comfy Cloud ключ — перед тем как администратор сохранит его в «Настройках».
 * Не принят — 400; Cloud не ответил — 503: ключ не сохраняется ни в том, ни в другом случае.
 */
@Injectable()
export class VerifyComfyApiKeyUseCase {
  constructor(
    @Inject(COMFY_CLOUD_PORT)
    private readonly cloud: IComfyCloudPort,
  ) {}

  async execute(apiKey: string): Promise<void> {
    try {
      await this.cloud.verifyKey(apiKey);
    } catch (error) {
      if (!(error instanceof ComfyError)) throw error;

      const rejected = error.code === 'api-key-invalid';
      throw new ErrorWithDetails({
        status: rejected ? HttpStatus.BAD_REQUEST : HttpStatus.SERVICE_UNAVAILABLE,
        message: error.message,
        details: [
          rejected
            ? GENERATIONS_MESSAGES.apiKeyRejectedDetails
            : GENERATIONS_MESSAGES.keyCheckFailedDetails,
          error.details,
        ]
          .filter(Boolean)
          .join('\n'),
      });
    }
  }
}
