import { Inject, Injectable } from '@nestjs/common';
import type { IntegrationName } from 'constants/settings';
import type { AuthUserType } from 'types/auth';
import type { IntegrationType } from 'types/settings';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { VerifyComfyApiKeyUseCase } from '~/modules/generations/application/use-cases/verify-comfy-api-key.use-case';
import { toIntegration } from '~/modules/settings/application/mappers/integration.mapper';
import { VerifyYandexDiskTokenUseCase } from '~/modules/yandex-disk/application/use-cases/verify-yandex-disk-token.use-case';

/**
 * Задать или заменить ключ сервиса. Сначала ключ проверяется в самом сервисе (кредиты не тратятся):
 * не принят или сервис не ответил — ошибка, прежний ключ остаётся. Принятый действует сразу.
 */
@Injectable()
export class SaveIntegrationKeyUseCase {
  private readonly verifiers: Record<IntegrationName, (value: string) => Promise<void>>;

  constructor(
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
    verifyComfyApiKey: VerifyComfyApiKeyUseCase,
    verifyYandexDiskToken: VerifyYandexDiskTokenUseCase,
  ) {
    this.verifiers = {
      comfyui: (value) => verifyComfyApiKey.execute(value),
      'yandex-disk': (value) => verifyYandexDiskToken.execute(value),
    };
  }

  async execute(
    name: IntegrationName,
    value: string,
    admin: AuthUserType,
  ): Promise<IntegrationType> {
    await this.verifiers[name](value);

    return toIntegration(await this.secrets.set(name, value, admin.login));
  }
}
